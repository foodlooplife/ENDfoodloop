/**
 * withPrivacyManifest — Expo Config Plugin
 *
 * Copies `templates/PrivacyInfo.xcprivacy` into the generated `ios/<AppName>/`
 * directory during `expo prebuild` (which EAS Build runs automatically).
 *
 * Apple requires every app that uses "Required Reason" APIs to ship a
 * PrivacyInfo.xcprivacy alongside its binary. Expo SDK 54 auto-generates a
 * minimal one, but this plugin replaces it with FoodLoop's curated version that
 * explicitly declares all accessed API categories (UserDefaults, FileTimestamp,
 * SystemBootTime, DiskSpace) and all data types collected (Health, Fitness,
 * Location, Email, Name, UsageData, CrashData, PurchaseHistory).
 *
 * See: https://developer.apple.com/documentation/bundleresources/privacy_manifest_files
 */

import {
  ConfigPlugin,
  createRunOncePlugin,
  withDangerousMod,
} from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

const withPrivacyManifest: ConfigPlugin = (config) => {
  return withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;

      const src = path.join(
        projectRoot,
        "templates",
        "PrivacyInfo.xcprivacy"
      );

      if (!fs.existsSync(src)) {
        console.warn(
          "[withPrivacyManifest] Source not found: templates/PrivacyInfo.xcprivacy — skipping."
        );
        return cfg;
      }

      const appName = cfg.name ?? "FoodLoop";
      const dest = path.join(
        cfg.modRequest.platformProjectRoot,
        appName,
        "PrivacyInfo.xcprivacy"
      );

      const destDir = path.dirname(dest);
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }

      fs.copyFileSync(src, dest);
      console.log(`[withPrivacyManifest] Copied PrivacyInfo.xcprivacy → ${dest}`);

      return cfg;
    },
  ]);
};

export default createRunOncePlugin(
  withPrivacyManifest,
  "withPrivacyManifest",
  "1.0.0"
);
