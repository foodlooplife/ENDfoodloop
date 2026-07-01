import {
  ConfigPlugin,
  withDangerousMod,
  withXcodeProject,
} from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

/**
 * Three-part fix for @clerk/expo + React Native 0.81 SPM/ClerkGoogleSignIn:
 *
 * PART A — spm.rb nil guards
 * Prevents crash when react-native's spm.rb calls project.targets.find for
 * ClerkGoogleSignIn (a vendored xcframework with no Pods project target → nil).
 *
 * PART B — SWIFT_INCLUDE_PATHS via withXcodeProject
 * ClerkGoogleSignIn.xcframework ships pre-compiled with `import ClerkExpo` in its
 * .swiftinterface. The FoodLoop app target needs to know where ClerkExpo.swiftmodule
 * lives. We set SWIFT_INCLUDE_PATHS directly in the .xcodeproj (not via Podfile)
 * so the fix is pattern-match-free and guaranteed to run.
 *
 * PART C — Podfile post_install fallback
 * Same SWIFT_INCLUDE_PATHS fix injected into the Pods project as well, so any
 * pod target that also imports ClerkExpo finds it. Uses a robust injection into
 * the existing react_native_post_install block (avoids the "multiple post_install
 * hooks" CocoaPods restriction).
 */
const withSpmNilFix: ConfigPlugin = (config) => {
  // ─── PART A: Patch spm.rb ────────────────────────────────────────────────
  config = withDangerousMod(config, [
    "ios",
    (modConfig) => {
      const rnRoot = path.dirname(
        require.resolve("react-native/package.json", {
          paths: [modConfig.modRequest.projectRoot],
        })
      );
      const spmPath = path.join(rnRoot, "scripts/cocoapods/spm.rb");

      if (!fs.existsSync(spmPath)) {
        console.warn(`[withSpmNilFix] spm.rb not found at ${spmPath} — skipping`);
        return modConfig;
      }

      let content = fs.readFileSync(spmPath, "utf-8");

      // Sentinel strings we insert so we can detect already-patched files.
      const GUARD_METHOD_SENTINEL = "    # [spmfix-A1]";
      const GUARD_BUILD_SENTINEL  = "        # [spmfix-A2]";

      if (
        content.includes(GUARD_METHOD_SENTINEL) &&
        content.includes(GUARD_BUILD_SENTINEL)
      ) {
        console.log("[withSpmNilFix] spm.rb already patched — skipping");
        return modConfig;
      }

      // Fix A1 — add_spm_to_target: if the named target is nil (e.g. ClerkExpo
      // is merged into ExpoModulesCore rather than compiled as its own pod
      // target), fall back to ExpoModulesCore so ClerkKit/ClerkKitUI still get
      // linked. Plain `return` would silently drop the SPM package.
      const TARGET_LINE =
        "  def add_spm_to_target(project, target, url, requirement, products)";
      const A1_PATCH =
        `  def add_spm_to_target(project, target, url, requirement, products)\n` +
        `    ${GUARD_METHOD_SENTINEL}\n` +
        `    if target.nil?\n` +
        `      target = project.targets.find { |t| t.name == 'ExpoModulesCore' }\n` +
        `      return if target.nil?\n` +
        `    end`;
      if (content.includes(TARGET_LINE) && !content.includes(GUARD_METHOD_SENTINEL)) {
        content = content.replace(TARGET_LINE, A1_PATCH);
        console.log("[withSpmNilFix] Fix A1: nil guard with ExpoModulesCore fallback in add_spm_to_target");
      }

      // Fix A2 — apply_on_post_install SWIFT_INCLUDE_PATHS workaround: same
      // fallback so the path is also set on ExpoModulesCore when the target
      // lookup returns nil.
      const BUILD_TARGET_ASSIGN = "        target = project.targets.find { |t| t.name == pod_name}";
      const BUILD_CONFIG_LINE   = "        target.build_configurations.each do |config|";
      const A2_PATCH =
        `        target = project.targets.find { |t| t.name == pod_name}\n` +
        `        ${GUARD_BUILD_SENTINEL}\n` +
        `        if target.nil?\n` +
        `          target = project.targets.find { |t| t.name == 'ExpoModulesCore' }\n` +
        `        end\n` +
        `        next if target.nil?`;
      // Only patch if both the target-assign and the build_config line are present
      // together (they're consecutive in spm.rb) and the sentinel is absent.
      const CONSECUTIVE = `${BUILD_TARGET_ASSIGN}\n${BUILD_CONFIG_LINE}`;
      if (content.includes(CONSECUTIVE) && !content.includes(GUARD_BUILD_SENTINEL)) {
        content = content.replace(
          CONSECUTIVE,
          `${A2_PATCH}\n${BUILD_CONFIG_LINE}`
        );
        console.log("[withSpmNilFix] Fix A2: nil guard + ExpoModulesCore fallback before build_configurations");
      }

      fs.writeFileSync(spmPath, content, "utf-8");
      console.log("[withSpmNilFix] spm.rb patched");
      return modConfig;
    },
  ]);

  // ─── PART B: Set SWIFT_INCLUDE_PATHS in main .xcodeproj ─────────────────
  // This is the primary fix for "no such module 'ClerkExpo'". We write directly
  // to the FoodLoop.xcodeproj build configurations — no Podfile pattern matching.
  config = withXcodeProject(config, (modConfig) => {
    const project = modConfig.modResults;
    const configurations = project.pbxXCBuildConfigurationSection();
    const MARKER_KEY = "CLERKEXPO_SWIFT_PATHS_PATCHED";

    for (const key in configurations) {
      const buildConfig = configurations[key];
      if (
        typeof buildConfig === "object" &&
        buildConfig !== null &&
        buildConfig.buildSettings
      ) {
        // Bump the app deployment target to iOS 17 (ClerkExpo requires it).
        // A lower app target embedding iOS-17 frameworks (ClerkKit/ClerkKitUI)
        // triggers dyld crashes at runtime and App Store processing rejections.
        // Mirrors @clerk/expo's own app.plugin.js (CLERK_MIN_IOS_VERSION = 17.0).
        const cur = buildConfig.buildSettings["IPHONEOS_DEPLOYMENT_TARGET"];
        if (cur && parseFloat(String(cur).replace(/"/g, "")) < 17.0) {
          buildConfig.buildSettings["IPHONEOS_DEPLOYMENT_TARGET"] = "17.0";
        }
        if (buildConfig.buildSettings[MARKER_KEY]) continue;
        // Include both the SYMROOT-based path (CocoaPods SPM output) and
        // BUILT_PRODUCTS_DIR (standard CocoaPods output) so the ClerkExpo
        // .swiftmodule is found regardless of Xcode's build location.
        buildConfig.buildSettings["SWIFT_INCLUDE_PATHS"] =
          '"$(inherited) ${SYMROOT}/${CONFIGURATION}${EFFECTIVE_PLATFORM_NAME}/ $(BUILT_PRODUCTS_DIR)"';
        buildConfig.buildSettings[MARKER_KEY] = "YES";
      }
    }
    console.log(
      "[withSpmNilFix] Fix B: SWIFT_INCLUDE_PATHS + iOS 17 target written to .xcodeproj"
    );
    return modConfig;
  });

  // ─── PART D: Force ios.deploymentTarget in Podfile.properties.json ───────
  // The generated Podfile does `platform :ios, podfile_properties['ios.deploymentTarget'] || '15.1'`.
  // ClerkExpo's pod requires iOS 17, so the whole pod install must target 17.0.
  // Without @clerk/expo's config plugin registered, nothing sets this — we do.
  config = withDangerousMod(config, [
    "ios",
    (modConfig) => {
      const propsPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "Podfile.properties.json"
      );
      let props: Record<string, unknown> = {};
      if (fs.existsSync(propsPath)) {
        try {
          props = JSON.parse(fs.readFileSync(propsPath, "utf-8"));
        } catch {
          props = {};
        }
      }
      const existing = props["ios.deploymentTarget"];
      if (!existing || parseFloat(String(existing)) < 17.0) {
        props["ios.deploymentTarget"] = "17.0";
        fs.writeFileSync(propsPath, JSON.stringify(props, null, 2) + "\n");
        console.log(
          "[withSpmNilFix] Fix D: ios.deploymentTarget set to 17.0 in Podfile.properties.json"
        );
      } else {
        console.log(
          "[withSpmNilFix] Fix D: ios.deploymentTarget already >= 17.0"
        );
      }
      return modConfig;
    },
  ]);

  // ─── PART C: Podfile post_install injection (belt + suspenders) ──────────
  // Also inject into the Pods project's post_install so that pod targets which
  // import ClerkExpo also find the module. We inject INTO the existing
  // react_native_post_install block to avoid the "multiple post_install hooks"
  // CocoaPods restriction.
  config = withDangerousMod(config, [
    "ios",
    (modConfig) => {
      const podfilePath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "Podfile"
      );

      if (!fs.existsSync(podfilePath)) {
        console.warn("[withSpmNilFix] Podfile not found — skipping Part C");
        return modConfig;
      }

      let podfile = fs.readFileSync(podfilePath, "utf-8");

      // Versioned marker: bump the suffix whenever the injected Ruby changes,
      // so a stale older block is never mistaken for the current logic.
      const MARKER = "# [withSpmNilFix-C:v2]";
      if (podfile.includes(MARKER)) {
        console.log("[withSpmNilFix] Part C already applied — skipping");
        return modConfig;
      }

      // Find the closing of react_native_post_install() — inject after it.
      // We match the `)` that closes react_native_post_install, then `  end`
      // (closing post_install do), then `end` (closing target block).
      const INJECT_AFTER = "    )\n  end\nend";
      if (!podfile.includes(INJECT_AFTER)) {
        console.warn(
          "[withSpmNilFix] Part C: injection point not found — skipping Podfile patch (Part B covers this)"
        );
        return modConfig;
      }

      // Ruby block injected AFTER react_native_post_install() closes.
      // Uses single-quoted strings so ${VAR} reaches Xcode as-is.
      //
      // WHY: spm.rb's clean_spm_dependencies_from_target() deletes ALL
      // XCRemoteSwiftPackageReference objects from the root, but leaves
      // dangling XCSwiftPackageProductDependency refs on pod targets (old
      // UUID → detached object). add_spm_to_target then re-adds the package
      // with a NEW UUID, and the dedup check (r.package == pkg) never matches
      // the dangling refs, so duplicates accumulate. The requirement hash also
      // uses Ruby symbol keys (:kind, :version) which some xcodeproj/Xcode
      // versions don't accept — we use string keys here.
      //
      // This block is idempotent: it cleans all ClerkKit/ClerkKitUI deps on
      // ClerkExpo, then re-adds exactly one of each with string-keyed reqs.
      const rubyBlock =
        `    )\n` +
        `    ${MARKER} Direct SPM fix for ClerkExpo (RN 0.81 + Clerk iOS SDK)\n` +
        `    begin\n` +
        `      pkg_class = Xcodeproj::Project::Object::XCRemoteSwiftPackageReference\n` +
        `      ref_class = Xcodeproj::Project::Object::XCSwiftPackageProductDependency\n` +
        `      clerk_target = installer.pods_project.targets.find { |t| t.name == 'ClerkExpo' }\n` +
        `      puts "[SpmFix] ClerkExpo target: #{clerk_target ? clerk_target.name : 'NOT FOUND'}"\n` +
        `      if clerk_target\n` +
        `        proj = installer.pods_project\n` +
        `        clerk_url = 'https://github.com/clerk/clerk-ios.git'\n` +
        `        # Remove ALL stale ClerkKit/ClerkKitUI product deps (dangling + duplicates)\n` +
        `        clerk_target.package_product_dependencies.delete_if { |r|\n` +
        `          r.class == ref_class && ['ClerkKit', 'ClerkKitUI'].include?(r.product_name)\n` +
        `        }\n` +
        `        # Ensure the package reference exists with string-keyed requirement\n` +
        `        pkg = proj.root_object.package_references.find { |r| r.class == pkg_class && r.repositoryURL == clerk_url }\n` +
        `        if pkg.nil?\n` +
        `          pkg = proj.new(pkg_class)\n` +
        `          pkg.repositoryURL = clerk_url\n` +
        `          pkg.requirement = { 'kind' => 'exactVersion', 'version' => '1.2.6' }\n` +
        `          proj.root_object.package_references << pkg\n` +
        `          puts "[SpmFix] Added clerk-ios package reference"\n` +
        `        else\n` +
        `          # Rewrite requirement with string keys to fix symbol-key serialisation\n` +
        `          pkg.requirement = { 'kind' => 'exactVersion', 'version' => '1.2.6' }\n` +
        `          puts "[SpmFix] Updated clerk-ios requirement keys"\n` +
        `        end\n` +
        `        # Add fresh product deps\n` +
        `        ['ClerkKit', 'ClerkKitUI'].each do |prod|\n` +
        `          ref = proj.new(ref_class)\n` +
        `          ref.package = pkg\n` +
        `          ref.product_name = prod\n` +
        `          clerk_target.package_product_dependencies << ref\n` +
        `          puts "[SpmFix] Linked #{prod} to ClerkExpo"\n` +
        `        end\n` +
        `        # SWIFT_INCLUDE_PATHS so the compiler finds ClerkKit.swiftmodule\n` +
        `        clerk_target.build_configurations.each do |c|\n` +
        `          c.build_settings['SWIFT_INCLUDE_PATHS'] = '$(inherited) \${SYMROOT}/\${CONFIGURATION}\${EFFECTIVE_PLATFORM_NAME}/ $(BUILT_PRODUCTS_DIR)'\n` +
        `        end\n` +
        `        puts "[SpmFix] ClerkExpo fix applied"\n` +
        `      end\n` +
        `    rescue => e\n` +
        `      puts "[SpmFix] ERROR: #{e.message}"\n` +
        `    end\n` +
        `  end\n` +
        `end`;

      podfile = podfile.replace(INJECT_AFTER, rubyBlock);
      fs.writeFileSync(podfilePath, podfile, "utf-8");
      console.log("[withSpmNilFix] Part C: Podfile post_install injected");
      return modConfig;
    },
  ]);

  return config;
};

export default withSpmNilFix;
