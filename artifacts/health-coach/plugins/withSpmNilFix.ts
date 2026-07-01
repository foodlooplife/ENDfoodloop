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

      const GUARD = "    return if target.nil?";
      const TARGET_LINE = "  def add_spm_to_target(project, target, url, requirement, products)";

      if (content.includes(GUARD)) {
        console.log("[withSpmNilFix] spm.rb already patched — skipping");
        return modConfig;
      }

      if (!content.includes(TARGET_LINE)) {
        console.warn("[withSpmNilFix] Expected method signature not found — skipping patch");
        return modConfig;
      }

      content = content.replace(
        TARGET_LINE,
        `${TARGET_LINE}\n${GUARD}`
      );

      fs.writeFileSync(spmPath, content, "utf-8");
      console.log("[withSpmNilFix] spm.rb patched: nil-target guard added to add_spm_to_target");

      return modConfig;
    },
  ]);
};

export default withSpmNilFix;
