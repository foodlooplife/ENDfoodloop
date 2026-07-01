import { ConfigPlugin, withDangerousMod } from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

/**
 * Patches react-native's spm.rb so that add_spm_to_target is a no-op
 * when the target cannot be found in the Pods project (returns nil).
 *
 * Root cause: @clerk/expo ships ClerkKit as an SPM dependency. React Native's
 * cocoapods/spm.rb iterates over ALL user targets (including our Watch extension
 * which is registered in the Xcode project but NOT in the Pods project). When it
 * calls project.targets.find { |t| t.name == pod_name } for the Watch target it
 * gets nil, then crashes on nil.package_product_dependencies at line 80.
 *
 * Fix: one-line guard at the top of add_spm_to_target.
 */
const withSpmNilFix: ConfigPlugin = (config) => {
  return withDangerousMod(config, [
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

      // Fix 1: nil guard at top of add_spm_to_target (crashes on .package_product_dependencies)
      const TARGET_LINE = "  def add_spm_to_target(project, target, url, requirement, products)";
      if (!content.includes(TARGET_LINE)) {
        console.warn("[withSpmNilFix] add_spm_to_target signature not found — skipping fix 1");
      } else if (!content.includes(GUARD_METHOD)) {
        content = content.replace(TARGET_LINE, `${TARGET_LINE}\n${GUARD_METHOD}`);
        console.log("[withSpmNilFix] Fix 1 applied: nil guard in add_spm_to_target");
      }

      // Fix 2: nil guard before target.build_configurations in apply_on_post_install
      // (same project.targets.find lookup repeated outside add_spm_to_target)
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
};

export default withSpmNilFix;
