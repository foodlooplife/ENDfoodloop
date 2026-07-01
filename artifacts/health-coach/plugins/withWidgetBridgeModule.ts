// withWidgetBridgeModule — Expo Config Plugin
// Copies the WidgetBridgeModule Swift + Objective-C bridge files into the main
// Xcode app target's compile sources so it registers as a React Native NativeModule.
//
// RN NativeModule pattern:
//   WidgetBridgeModule.swift  — @objc(WidgetBridgeModule) class, logic
//   WidgetBridgeModule.m      — RCT_EXTERN_MODULE bridge, exposes to JS bridge
//
// JS access: NativeModules.WidgetBridgeModule (modules/WidgetBridge/index.ts)

import {
  ConfigPlugin,
  withDangerousMod,
  withXcodeProject,
} from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

const MODULE_DIR = path.resolve(__dirname, "../modules/WidgetBridge/ios");
const SWIFT_FILENAME = "WidgetBridgeModule.swift";
const OBJC_FILENAME  = "WidgetBridgeModule.m";

export const withWidgetBridgeModule: ConfigPlugin = (config) => {
  config = withCopyBridgeSources(config);
  config = withBridgeSourcesInTarget(config);
  return config;
};

// Step 1: Copy both files into the ios/<ProjectName>/ directory
const withCopyBridgeSources: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "ios",
    (mod) => {
      const iosDir = mod.modRequest.platformProjectRoot;
      const projectName = mod.modRequest.projectName ?? "FoodLoop";
      const dstDir = path.join(iosDir, projectName);

      if (!fs.existsSync(dstDir)) {
        fs.mkdirSync(dstDir, { recursive: true });
      }

      for (const filename of [SWIFT_FILENAME, OBJC_FILENAME]) {
        const src = path.join(MODULE_DIR, filename);
        const dst = path.join(dstDir, filename);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dst);
        } else {
          console.warn(`[withWidgetBridgeModule] Source not found: ${src}`);
        }
      }
      return mod;
    },
  ]);

// Step 2: Add both source files + WatchConnectivity framework to the main app target.
// WatchConnectivity is required because WidgetBridgeModule.swift imports it to push
// score snapshots from the iPhone to the Apple Watch.
const withBridgeSourcesInTarget: ConfigPlugin = (config) =>
  withXcodeProject(config, (mod) => {
    const xcodeProject = mod.modResults;
    const projectName = mod.modRequest.projectName ?? "FoodLoop";

    // Find the main app target uuid
    const targets = xcodeProject.pbxNativeTargetSection();
    let mainTargetUuid: string | undefined;
    for (const [uuid, target] of Object.entries(targets)) {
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

    if (!mainTargetUuid) {
      console.warn(`[withWidgetBridgeModule] Could not find main target "${projectName}"`);
      return mod;
    }

    // Add source files — only if they were actually copied into ios/<ProjectName>/ first.
    const xcodeProjectPath = (xcodeProject as { filepath?: string }).filepath ?? "";
    const iosDir = path.dirname(path.dirname(xcodeProjectPath));
    const dstDir = path.join(iosDir, projectName);

    let anyFileAdded = false;
    for (const filename of [SWIFT_FILENAME, OBJC_FILENAME]) {
      const dstFile = path.join(dstDir, filename);
      if (!fs.existsSync(dstFile)) {
        console.warn(`[withWidgetBridgeModule] Skipping ${filename} — not present in ${dstDir}`);
        continue;
      }
      const relPath = `${projectName}/${filename}`;
      const sources = xcodeProject.pbxSourcesBuildPhaseObj(mainTargetUuid);
      if (sources) {
        const alreadyAdded = (sources.files ?? []).some(
          (f: { comment?: string }) => f.comment?.includes(filename)
        );
        if (alreadyAdded) continue;
      }
      xcodeProject.addSourceFile(relPath, { target: mainTargetUuid }, mainTargetUuid);
      anyFileAdded = true;
    }

    // Only link WatchConnectivity if we actually added WidgetBridgeModule.swift
    // (the framework import lives in that file).
    if (anyFileAdded) {
      xcodeProject.addFramework("WatchConnectivity.framework", { target: mainTargetUuid });
    }

    return mod;
  });
