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

      const GUARD_METHOD = "    return if target.nil?";
      const GUARD_BUILD = "        next if target.nil?";

      if (content.includes(GUARD_METHOD) && content.includes(GUARD_BUILD)) {
        console.log("[withSpmNilFix] spm.rb already patched — skipping");
        return modConfig;
      }

      const TARGET_LINE =
        "  def add_spm_to_target(project, target, url, requirement, products)";
      if (content.includes(TARGET_LINE) && !content.includes(GUARD_METHOD)) {
        content = content.replace(TARGET_LINE, `${TARGET_LINE}\n${GUARD_METHOD}`);
        console.log("[withSpmNilFix] Fix A1: nil guard in add_spm_to_target");
      }

      const BUILD_CONFIG_LINE = "        target.build_configurations.each do |config|";
      if (content.includes(BUILD_CONFIG_LINE) && !content.includes(GUARD_BUILD)) {
        content = content.replace(
          BUILD_CONFIG_LINE,
          `        next if target.nil?\n${BUILD_CONFIG_LINE}`
        );
        console.log("[withSpmNilFix] Fix A2: nil guard before build_configurations");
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
      "[withSpmNilFix] Fix B: SWIFT_INCLUDE_PATHS written to .xcodeproj"
    );
    return modConfig;
  });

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

      const MARKER = "# [withSpmNilFix-C]";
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

      // Ruby single-quoted strings: \${...} → literal ${...} in the file,
      // which Xcode expands as a build variable at build time.
      const rubyBlock =
        `    )\n` +
        `    ${MARKER} SWIFT_INCLUDE_PATHS for ClerkExpo (vendored xcframework)\n` +
        `    installer.pods_project.targets.each do |t|\n` +
        `      t.build_configurations.each do |c|\n` +
        `        c.build_settings['SWIFT_INCLUDE_PATHS'] = '$(inherited) \${SYMROOT}/\${CONFIGURATION}\${EFFECTIVE_PLATFORM_NAME}/ $(BUILT_PRODUCTS_DIR)'\n` +
        `      end\n` +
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
