import { ConfigPlugin, withDangerousMod } from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

/**
 * Two-part fix for @clerk/expo + Watch extension + React Native 0.81 SPM integration:
 *
 * PART A — spm.rb nil guards
 * React Native's cocoapods/spm.rb crashes when project.targets.find returns nil.
 * This happens because ClerkGoogleSignIn ships as a vendored xcframework (no compilable
 * Pods target), so its name lookup in the Pods project returns nil. We add two guards.
 *
 * PART B — Podfile SWIFT_INCLUDE_PATHS fallback
 * Because the nil guard skips the SWIFT_INCLUDE_PATHS setup that spm.rb would normally
 * do, the ClerkExpo module can't be found by downstream consumers. We add an explicit
 * post_install block to the Podfile that sets the search path on every pod target,
 * which is the standard Clerk/CocoaPods workaround for "no such module 'ClerkExpo'".
 */
const withSpmNilFix: ConfigPlugin = (config) => {
  // PART A: Patch spm.rb in react-native node_modules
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
        console.log("[withSpmNilFix] spm.rb already fully patched — skipping");
        return modConfig;
      }

      // Fix 1: nil guard at top of add_spm_to_target
      const TARGET_LINE = "  def add_spm_to_target(project, target, url, requirement, products)";
      if (!content.includes(TARGET_LINE)) {
        console.warn("[withSpmNilFix] add_spm_to_target signature not found — skipping fix 1");
      } else if (!content.includes(GUARD_METHOD)) {
        content = content.replace(TARGET_LINE, `${TARGET_LINE}\n${GUARD_METHOD}`);
        console.log("[withSpmNilFix] Fix 1 applied: nil guard in add_spm_to_target");
      }

      // Fix 2: nil guard before target.build_configurations in apply_on_post_install
      const BUILD_CONFIG_LINE = "        target.build_configurations.each do |config|";
      const PATCHED_BUILD_CONFIG = `        next if target.nil?\n${BUILD_CONFIG_LINE}`;
      if (!content.includes(BUILD_CONFIG_LINE)) {
        console.warn("[withSpmNilFix] build_configurations line not found — skipping fix 2");
      } else if (!content.includes(GUARD_BUILD)) {
        content = content.replace(BUILD_CONFIG_LINE, PATCHED_BUILD_CONFIG);
        console.log("[withSpmNilFix] Fix 2 applied: nil guard before build_configurations");
      }

      fs.writeFileSync(spmPath, content, "utf-8");
      console.log("[withSpmNilFix] spm.rb patched successfully");
      return modConfig;
    },
  ]);

  // PART B: Patch the Podfile to add SWIFT_INCLUDE_PATHS to all pod targets.
  // This is the standard workaround when spm.rb cannot find a vendored-framework
  // pod's target (returns nil) and therefore skips the module search-path setup.
  // Without this, "no such module 'ClerkExpo'" appears at Xcode build time.
  config = withDangerousMod(config, [
    "ios",
    (modConfig) => {
      const podfilePath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "Podfile"
      );

      if (!fs.existsSync(podfilePath)) {
        console.warn("[withSpmNilFix] Podfile not found — skipping SWIFT_INCLUDE_PATHS fix");
        return modConfig;
      }

      let podfile = fs.readFileSync(podfilePath, "utf-8");

      const MARKER = "# [withSpmNilFix] SWIFT_INCLUDE_PATHS";
      if (podfile.includes(MARKER)) {
        console.log("[withSpmNilFix] Podfile already patched — skipping");
        return modConfig;
      }

      // CocoaPods only allows ONE post_install block. We must inject INTO the
      // existing block that react_native_post_install lives in, not add a second one.
      // We find the closing of the react_native_post_install() call and insert after it.
      const INJECT_AFTER = "    )\n  end\nend";
      if (!podfile.includes(INJECT_AFTER)) {
        console.warn("[withSpmNilFix] Could not find post_install injection point — skipping Podfile patch");
        return modConfig;
      }

      // Set SWIFT_INCLUDE_PATHS as a plain string (not array) — Xcode expects a
      // space-separated string. Both build dirs are included so ClerkExpo.swiftmodule
      // is found regardless of where CocoaPods places the compiled artifact.
      const injection = `    )\n    ${MARKER}\n    # Ensures ClerkExpo Swift module (from @clerk/expo SPM integration) is found.\n    # spm.rb skips SWIFT_INCLUDE_PATHS setup for vendored-xcframework targets (nil).\n    installer.pods_project.targets.each do |t|\n      t.build_configurations.each do |c|\n        c.build_settings['SWIFT_INCLUDE_PATHS'] = '$(inherited) \${SYMROOT}/\${CONFIGURATION}\${EFFECTIVE_PLATFORM_NAME}/ $(BUILT_PRODUCTS_DIR)'\n      end\n    end\n  end\nend`;

      podfile = podfile.replace(INJECT_AFTER, injection);
      fs.writeFileSync(podfilePath, podfile, "utf-8");
      console.log("[withSpmNilFix] Podfile patched: SWIFT_INCLUDE_PATHS injected into existing post_install block");
      return modConfig;
    },
  ]);

  return config;
};

export default withSpmNilFix;
