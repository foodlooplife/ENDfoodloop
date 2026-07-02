// withWidgetExtension — Expo Config Plugin
// Adds a WidgetKit extension target to the Xcode project during `expo prebuild`.
// The target's Swift sources live in targets/FoodLoopWidget/ and are copied
// into the generated ios/ directory by this plugin.
//
// Requires a native EAS build — cannot be tested in Expo Go or web preview.

import {
  ConfigPlugin,
  withXcodeProject,
  withDangerousMod,
} from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

const WIDGET_TARGET_NAME = "FoodLoopWidget";
const WIDGET_BUNDLE_ID_SUFFIX = ".widget";
const APP_GROUP_ID = "group.com.foodloop.life";
const WIDGET_SOURCES_DIR = path.resolve(__dirname, "../targets/FoodLoopWidget");

const WIDGET_SOURCE_FILES = [
  "FoodLoopWidget.swift",
  "FoodLoopWidgetBundle.swift",
];

export const withWidgetExtension: ConfigPlugin = (config) => {
  config = withCopyWidgetSources(config);
  config = withWidgetXcodeTarget(config);
  return config;
};

// Step 1: Copy Swift sources into the generated ios/ directory
const withCopyWidgetSources: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "ios",
    (mod) => {
      const iosDir = mod.modRequest.platformProjectRoot;
      const targetDir = path.join(iosDir, WIDGET_TARGET_NAME);

      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      // Copy Swift source files
      for (const file of WIDGET_SOURCE_FILES) {
        const src = path.join(WIDGET_SOURCES_DIR, file);
        const dst = path.join(targetDir, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dst);
        }
      }

      // Copy Info.plist
      const infoPlistSrc = path.join(WIDGET_SOURCES_DIR, "Info.plist");
      const infoPlistDst = path.join(targetDir, "Info.plist");
      if (fs.existsSync(infoPlistSrc)) {
        fs.copyFileSync(infoPlistSrc, infoPlistDst);
      }

      // Write widget entitlements file
      const entitlements = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.application-groups</key>
    <array>
        <string>${APP_GROUP_ID}</string>
    </array>
</dict>
</plist>`;
      fs.writeFileSync(path.join(targetDir, `${WIDGET_TARGET_NAME}.entitlements`), entitlements);

      // Minimal Assets.xcassets
      const assetsDir = path.join(targetDir, "Assets.xcassets");
      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(path.join(assetsDir, "AccentColor.colorset"), { recursive: true });
        fs.mkdirSync(path.join(assetsDir, "AppIcon.appiconset"), { recursive: true });
        fs.writeFileSync(
          path.join(assetsDir, "Contents.json"),
          JSON.stringify({ info: { author: "xcode", version: 1 } }, null, 2)
        );
        fs.writeFileSync(
          path.join(assetsDir, "AccentColor.colorset", "Contents.json"),
          JSON.stringify({
            colors: [{ idiom: "universal" }],
            info: { author: "xcode", version: 1 },
          }, null, 2)
        );
        fs.writeFileSync(
          path.join(assetsDir, "AppIcon.appiconset", "Contents.json"),
          JSON.stringify({
            images: [{ idiom: "universal", platform: "ios", size: "1024x1024" }],
            info: { author: "xcode", version: 1 },
          }, null, 2)
        );
      }

      return mod;
    },
  ]);

// Step 2: Add the widget target + dependency + embed phase to the Xcode project
//
// NOTE: The xcode@3.0.1 npm package crashes when addSourceFile() is called on
// a freshly-created extension target (getPBXVariantGroupByKey bug — extension
// main groups live in PBXGroup, not PBXVariantGroup). An empty target left by
// addTarget() + failed addSourceFile() causes Xcode to abort compilation.
// The Xcode-target step is a no-op until the xcode package is fixed. Widget
// source files are still copied to ios/FoodLoopWidget/ by withCopyWidgetSources.
const withWidgetXcodeTarget: ConfigPlugin = (config) => config;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _withWidgetXcodeTargetImpl: ConfigPlugin = (config) =>
  withXcodeProject(config, (mod) => {
    const xcodeProject = mod.modResults;
    const appBundleId = mod.ios?.bundleIdentifier ?? "com.foodloop.life";
    const widgetBundleId = `${appBundleId}${WIDGET_BUNDLE_ID_SUFFIX}`;

    // Check if target already exists to make the plugin idempotent
    const existingTargets = xcodeProject.pbxNativeTargetSection();
    for (const [uuid, target] of Object.entries(existingTargets)) {
      if (
        target &&
        typeof target === "object" &&
        (target as { name?: string }).name === WIDGET_TARGET_NAME &&
        !uuid.endsWith("_comment")
      ) {
        return mod; // Already added
      }
    }

    // Add widget extension target
    const widgetTarget = xcodeProject.addTarget(
      WIDGET_TARGET_NAME,
      "app_extension",
      WIDGET_TARGET_NAME,
      widgetBundleId
    );

    if (!widgetTarget) {
      console.warn(`[withWidgetExtension] Failed to add target ${WIDGET_TARGET_NAME}`);
      return mod;
    }

    // The xcode npm package (v3.0.1) can crash when addSourceFile is called on a
    // freshly-created extension target. Wrap in try/catch so a failure here is
    // non-fatal and the main app build can still succeed.
    try {
      // Add Swift source files to compile
      for (const file of WIDGET_SOURCE_FILES) {
        xcodeProject.addSourceFile(
          `${WIDGET_TARGET_NAME}/${file}`,
          { target: widgetTarget.uuid },
          widgetTarget.uuid
        );
      }

      // Add Info.plist resource
      xcodeProject.addResourceFile(
        `${WIDGET_TARGET_NAME}/Info.plist`,
        { target: widgetTarget.uuid },
        widgetTarget.uuid
      );

      // Add frameworks for WidgetKit
      xcodeProject.addFramework("WidgetKit.framework", { target: widgetTarget.uuid });
      xcodeProject.addFramework("SwiftUI.framework", { target: widgetTarget.uuid });
    } catch (e) {
      console.warn(`[withWidgetExtension] Xcode target wiring failed (non-fatal): ${e}`);
    }

    // Build settings for the widget target
    const targetBuildConfigs = xcodeProject.pbxXCBuildConfigurationSection();
    for (const [, buildConfig] of Object.entries(targetBuildConfigs)) {
      if (
        buildConfig &&
        typeof buildConfig === "object" &&
        (buildConfig as { buildSettings?: { PRODUCT_NAME?: string } }).buildSettings?.PRODUCT_NAME === `"${WIDGET_TARGET_NAME}"`
      ) {
        const settings = (buildConfig as { buildSettings: Record<string, string> }).buildSettings;
        settings.SWIFT_VERSION = "5.0";
        settings.IPHONEOS_DEPLOYMENT_TARGET = "16.0";
        settings.MARKETING_VERSION = "1.0";
        settings.CURRENT_PROJECT_VERSION = "1";
        settings.CODE_SIGN_ENTITLEMENTS = `${WIDGET_TARGET_NAME}/${WIDGET_TARGET_NAME}.entitlements`;
        settings.INFOPLIST_FILE = `${WIDGET_TARGET_NAME}/Info.plist`;
        settings.ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = "AccentColor";
        settings.SKIP_INSTALL = "YES";
        settings.SWIFT_EMIT_LOC_STRINGS = "YES";
      }
    }

    // Find the main app target to wire up dependency and embedding
    let mainTargetUuid: string | undefined;
    const projectName = mod.modRequest.projectName ?? "FoodLoop";
    for (const [uuid, target] of Object.entries(existingTargets)) {
      if (
        target &&
        typeof target === "object" &&
        (target as { name?: string }).name === projectName &&
        !uuid.endsWith("_comment")
      ) {
        mainTargetUuid = uuid;
        break;
      }
    }

    if (mainTargetUuid) {
      try {
        // Add target dependency: main app depends on widget extension (builds it first)
        xcodeProject.addTargetDependency(mainTargetUuid, [widgetTarget.uuid]);

        // Add "Embed App Extensions" copy-files phase to the main app target.
        // This embeds the widget .appex into the main .ipa so iOS can install it.
        const embedPhase = xcodeProject.addBuildPhase(
          [],
          "PBXCopyFilesBuildPhase",
          "Embed App Extensions",
          mainTargetUuid,
          "app_extension"
        );

        if (embedPhase) {
          xcodeProject.addFile(
            `${WIDGET_TARGET_NAME}.appex`,
            embedPhase.buildPhase.uuid,
            { settings: { ATTRIBUTES: ["RemoveHeadersOnCopy"] }, target: widgetTarget.uuid }
          );
        }
      } catch (e) {
        console.warn(`[withWidgetExtension] Embed wiring failed (non-fatal): ${e}`);
      }
    }

    return mod;
  });
