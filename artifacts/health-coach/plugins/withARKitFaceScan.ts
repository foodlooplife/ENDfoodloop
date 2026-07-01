// withARKitFaceScan — Expo Config Plugin
// Adds ARKit Face Tracking capability and required Info.plist entries.
// Also registers the ARFaceScanModule native files with the main Xcode target.
//
// What it does:
//   1. Sets NSCameraUsageDescription (for ARKit camera feed)
//   2. Sets NSFaceIDUsageDescription (already present; kept for ARKit context)
//   3. Adds ARKit capability (ARFaceTracking) to the iOS target
//   4. Copies ARFaceScanModule.swift + .m into ios/<ProjectName>/
//   5. Adds them to the main app Xcode target compile sources
//   6. Links ARKit.framework

import {
  ConfigPlugin,
  createRunOncePlugin,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} from "@expo/config-plugins";
import * as fs from "fs";
import * as path from "path";

const MODULE_DIR = path.resolve(__dirname, "../modules/ARFaceScan/ios");

// All native source files that belong in the main app Xcode target.
const NATIVE_FILES = [
  "ARFaceScanModule.swift",
  "ARFaceScanModule.m",
  "ARFaceScanNativeView.swift",
  "ARFaceScanNativeViewManager.swift",
  "ARFaceScanNativeViewManager.m",
];

const withARKitInfoPlist: ConfigPlugin = (config) =>
  withInfoPlist(config, (mod) => {
    const plist = mod.modResults;

    // Camera access for the ARKit live camera feed.
    // Keep the existing barcode description if already set — append ARKit purpose.
    const existingCamera = plist["NSCameraUsageDescription"] as string | undefined;
    if (!existingCamera || !existingCamera.includes("ARKit")) {
      plist["NSCameraUsageDescription"] =
        "FoodLoop nutzt die Kamera, um Lebensmittel-Barcodes zu scannen und dein Gesicht für den Digitalen Zwilling zu scannen.";
    }

    // Face ID usage string is already set; add clarity for ARKit context.
    const existingFaceID = plist["NSFaceIDUsageDescription"] as string | undefined;
    if (!existingFaceID) {
      plist["NSFaceIDUsageDescription"] =
        "FoodLoop nutzt Face ID, damit du dich sicher anmelden kannst und optional dein Gesicht für den Digitalen Zwilling scannen kannst.";
    }

    // ARFaceTracking capability declaration.
    // UIRequiredDeviceCapabilities informs the App Store which hardware is
    // used. We declare "arkit" so the system knows ARKit is used. Note: this
    // does NOT make ARKit a hard install requirement — the app guards its use
    // at runtime and degrades gracefully on non-TrueDepth devices.
    const caps = (plist["UIRequiredDeviceCapabilities"] as string[] | undefined) ?? [];
    if (!caps.includes("arkit")) {
      plist["UIRequiredDeviceCapabilities"] = [...caps, "arkit"];
    }

    return mod;
  });

const withARKitCopyModule: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "ios",
    (mod) => {
      const iosDir = mod.modRequest.platformProjectRoot;
      const projectName = mod.modRequest.projectName ?? "FoodLoop";
      const dstDir = path.join(iosDir, projectName);

      if (!fs.existsSync(dstDir)) {
        fs.mkdirSync(dstDir, { recursive: true });
      }

      for (const filename of NATIVE_FILES) {
        const src = path.join(MODULE_DIR, filename);
        const dst = path.join(dstDir, filename);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dst);
        } else {
          console.warn(`[withARKitFaceScan] Source not found: ${src}`);
        }
      }
      return mod;
    },
  ]);

const withARKitXcodeTarget: ConfigPlugin = (config) =>
  withXcodeProject(config, (mod) => {
    const xcodeProject = mod.modResults;
    const projectName = mod.modRequest.projectName ?? "FoodLoop";

    // Find the main app target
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
      console.warn(`[withARKitFaceScan] Could not find main target "${projectName}"`);
      return mod;
    }

    // Add all native source files to compile sources — only if the file was
    // actually copied into the ios/<ProjectName>/ directory first.
    const xcodeProjectPath = (xcodeProject as { filepath?: string }).filepath ?? "";
    const iosDir = path.dirname(path.dirname(xcodeProjectPath));
    const dstDir = path.join(iosDir, projectName);

    for (const filename of NATIVE_FILES) {
      const dstFile = path.join(dstDir, filename);
      if (!fs.existsSync(dstFile)) {
        console.warn(`[withARKitFaceScan] Skipping ${filename} — not present in ${dstDir}`);
        continue;
      }
      const relPath = `${projectName}/${filename}`;
      const sources = xcodeProject.pbxSourcesBuildPhaseObj(mainTargetUuid);
      if (sources) {
        const alreadyAdded = (sources.files ?? []).some(
          (f: { comment?: string }) => f.comment?.includes(filename),
        );
        if (alreadyAdded) continue;
      }
      try {
        xcodeProject.addSourceFile(relPath, { target: mainTargetUuid }, mainTargetUuid);
      } catch (e) {
        console.warn(`[withARKitFaceScan] addSourceFile ${filename} failed (non-fatal): ${e}`);
      }
    }

    // Link ARKit framework
    try {
      xcodeProject.addFramework("ARKit.framework", { target: mainTargetUuid });
    } catch (e) {
      console.warn(`[withARKitFaceScan] addFramework ARKit failed (non-fatal): ${e}`);
    }

    return mod;
  });

const withARKitFaceScan: ConfigPlugin = (config) => {
  config = withARKitInfoPlist(config);
  config = withARKitCopyModule(config);
  config = withARKitXcodeTarget(config);
  return config;
};

export default createRunOncePlugin(withARKitFaceScan, "withARKitFaceScan", "1.0.0");
