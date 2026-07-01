// withWatchExtension — Expo Config Plugin
// Adds a watchOS App target to the Xcode project during `expo prebuild`.
// The Watch app sources live in targets/FoodLoopWatch/ and are copied
// into the generated ios/ directory by this plugin.
//
// Architecture: standalone SwiftUI watchOS App (watchOS 7+, no separate
// Watch Extension target needed). The companion relationship is declared via
// WKCompanionAppBundleIdentifier in the Watch Info.plist.
//
// Requires a native EAS build — cannot be tested in Expo Go or web preview.

import {
  ConfigPlugin,
  withXcodeProject,
  withDangerousMod,
} from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

const WATCH_TARGET_NAME = "FoodLoopWatch";
const WATCH_BUNDLE_ID_SUFFIX = ".watchkitapp";
const APP_GROUP_ID = "group.life.foodloop.app";
const WATCH_SOURCES_DIR = path.resolve(__dirname, "../targets/FoodLoopWatch");

const WATCH_SOURCE_FILES = [
  "FoodLoopWatchApp.swift",
  "ContentView.swift",
  "ComplicationController.swift",
  "WatchConnectivityManager.swift",
  "QuickCheckinView.swift",
];

export const withWatchExtension: ConfigPlugin = (config) => {
  config = withCopyWatchSources(config);
  config = withWatchXcodeTarget(config);
  return config;
};

// Step 1: Copy Watch sources into the generated ios/ directory
const withCopyWatchSources: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "ios",
    (mod) => {
      const iosDir = mod.modRequest.platformProjectRoot;
      const targetDir = path.join(iosDir, WATCH_TARGET_NAME);
      const appBundleId = mod.ios?.bundleIdentifier ?? "life.foodloop.app";

      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      for (const file of WATCH_SOURCE_FILES) {
        const src = path.join(WATCH_SOURCES_DIR, file);
        const dst = path.join(targetDir, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dst);
        }
      }

      // Write Info.plist with WKCompanionAppBundleIdentifier so iOS knows
      // this Watch app is paired to the FoodLoop iPhone app.
      const infoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>$(DEVELOPMENT_LANGUAGE)</string>
    <key>CFBundleDisplayName</key>
    <string>FoodLoop</string>
    <key>CFBundleExecutable</key>
    <string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key>
    <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>$(PRODUCT_NAME)</string>
    <key>CFBundlePackageType</key>
    <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
    <key>CFBundleShortVersionString</key>
    <string>$(MARKETING_VERSION)</string>
    <key>CFBundleVersion</key>
    <string>$(CURRENT_PROJECT_VERSION)</string>
    <key>UISupportedInterfaceOrientations</key>
    <array>
        <string>UIInterfaceOrientationPortrait</string>
        <string>UIInterfaceOrientationPortraitUpsideDown</string>
    </array>
    <key>WKApplication</key>
    <true/>
    <key>WKWatchKitApp</key>
    <true/>
    <key>WKCompanionAppBundleIdentifier</key>
    <string>${appBundleId}</string>
    <key>CLKComplicationPrincipalClass</key>
    <string>$(PRODUCT_MODULE_NAME).ComplicationController</string>
</dict>
</plist>`;
      fs.writeFileSync(path.join(targetDir, "Info.plist"), infoPlist);

      // Entitlements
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
      fs.writeFileSync(path.join(targetDir, `${WATCH_TARGET_NAME}.entitlements`), entitlements);

      // Assets.xcassets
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
            images: [{ idiom: "universal", platform: "watchos", size: "1024x1024" }],
            info: { author: "xcode", version: 1 },
          }, null, 2)
        );
      }

      return mod;
    },
  ]);

// Step 2: Add the Watch target + companion wiring to the Xcode project
//
// NOTE: The xcode@3.0.1 npm package crashes when addSourceFile() is called on
// a freshly-created extension target because getPBXVariantGroupByKey() cannot
// find the main group UUID (it lives in PBXGroup, not PBXVariantGroup).
// addTarget() + failing addSourceFile() leaves an empty target in the project
// which then causes Xcode compilation to fail. Until the xcode package is
// updated or a lower-level workaround is in place, the whole Xcode-target step
// is a no-op so the main app can build cleanly. The Watch source files are
// still copied to ios/FoodLoopWatch/ by withCopyWatchSources.
const withWatchXcodeTarget: ConfigPlugin = (config) => config;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _withWatchXcodeTargetImpl: ConfigPlugin = (config) =>
  withXcodeProject(config, (mod) => {
    const xcodeProject = mod.modResults;
    const appBundleId = mod.ios?.bundleIdentifier ?? "life.foodloop.app";
    const watchBundleId = `${appBundleId}${WATCH_BUNDLE_ID_SUFFIX}`;

    // Idempotency check
    const existingTargets = xcodeProject.pbxNativeTargetSection();
    for (const [uuid, target] of Object.entries(existingTargets)) {
      if (
        target &&
        typeof target === "object" &&
        (target as { name?: string }).name === WATCH_TARGET_NAME &&
        !uuid.endsWith("_comment")
      ) {
        return mod;
      }
    }

    const watchTarget = xcodeProject.addTarget(
      WATCH_TARGET_NAME,
      "watch2_app",
      WATCH_TARGET_NAME,
      watchBundleId
    );

    if (!watchTarget) {
      console.warn(`[withWatchExtension] Failed to add Watch target`);
      return mod;
    }

    // The xcode npm package (v3.0.1) can crash when addSourceFile is called on a
    // freshly-created extension target whose main group UUID doesn't yet exist in
    // the PBXVariantGroup section. Wrap all xcode mutations in try/catch so that
    // a failure here only skips Watch target wiring instead of aborting prebuild.
    try {
      for (const file of WATCH_SOURCE_FILES) {
        xcodeProject.addSourceFile(
          `${WATCH_TARGET_NAME}/${file}`,
          { target: watchTarget.uuid },
          watchTarget.uuid
        );
      }

      xcodeProject.addResourceFile(
        `${WATCH_TARGET_NAME}/Info.plist`,
        { target: watchTarget.uuid },
        watchTarget.uuid
      );

      // watchOS requires WatchKit + SwiftUI + ClockKit + WatchConnectivity
      xcodeProject.addFramework("WatchKit.framework", { target: watchTarget.uuid });
      xcodeProject.addFramework("SwiftUI.framework", { target: watchTarget.uuid });
      xcodeProject.addFramework("ClockKit.framework", { target: watchTarget.uuid });
      xcodeProject.addFramework("WatchConnectivity.framework", { target: watchTarget.uuid });
    } catch (e) {
      console.warn(`[withWatchExtension] Xcode target wiring failed (non-fatal): ${e}`);
    }

    // Build settings for the Watch target
    const targetBuildConfigs = xcodeProject.pbxXCBuildConfigurationSection();
    for (const [, buildConfig] of Object.entries(targetBuildConfigs)) {
      if (
        buildConfig &&
        typeof buildConfig === "object" &&
        (buildConfig as { buildSettings?: { PRODUCT_NAME?: string } }).buildSettings?.PRODUCT_NAME === `"${WATCH_TARGET_NAME}"`
      ) {
        const settings = (buildConfig as { buildSettings: Record<string, string> }).buildSettings;
        settings.SWIFT_VERSION = "5.0";
        settings.WATCHOS_DEPLOYMENT_TARGET = "7.0";
        settings.MARKETING_VERSION = "1.0";
        settings.CURRENT_PROJECT_VERSION = "1";
        settings.CODE_SIGN_ENTITLEMENTS = `${WATCH_TARGET_NAME}/${WATCH_TARGET_NAME}.entitlements`;
        settings.INFOPLIST_FILE = `${WATCH_TARGET_NAME}/Info.plist`;
        settings.ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = "AccentColor";
        settings.SKIP_INSTALL = "YES";
        settings.SWIFT_EMIT_LOC_STRINGS = "YES";
        settings.SDKROOT = "watchos";
        settings.TARGETED_DEVICE_FAMILY = "4";
        // Standalone watchOS app (no separate extension target needed for watchOS 7+)
        settings.WK_APPLICATION_BUNDLE_IDENTIFIER = watchBundleId;
      }
    }

    // Wire the Watch app into the main iPhone app target:
    // 1. Dependency so the watch app is built first
    // 2. Embed Watch Apps build phase embeds the .app inside the .ipa
    const projectName = mod.modRequest.projectName ?? "FoodLoop";
    let mainTargetUuid: string | undefined;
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
        xcodeProject.addTargetDependency(mainTargetUuid, [watchTarget.uuid]);

        // "Embed Watch Content" copy-files phase (dstSubfolderSpec 16 = Watch apps)
        const watchEmbedPhase = xcodeProject.addBuildPhase(
          [],
          "PBXCopyFilesBuildPhase",
          "Embed Watch Content",
          mainTargetUuid,
          "watch2_app"
        );

        if (watchEmbedPhase) {
          xcodeProject.addFile(
            `${WATCH_TARGET_NAME}.app`,
            watchEmbedPhase.buildPhase.uuid,
            { settings: { ATTRIBUTES: ["RemoveHeadersOnCopy"] }, target: watchTarget.uuid }
          );
        }
      } catch (e) {
        console.warn(`[withWatchExtension] Embed wiring failed (non-fatal): ${e}`);
      }
    }

    return mod;
  });
