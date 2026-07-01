/**
 * Expo Config Plugin — Siri Shortcuts & NSUserActivity (iOS)
 *
 * What this does:
 *  1. Adds NSUserActivityTypes to Info.plist (four intent identifiers).
 *  2. Adds com.apple.developer.siri entitlement so iOS allows shortcut
 *     suggestions on the lock screen / Spotlight.
 *  3. Writes a Swift helper (FoodLoopSiriModule) + its ObjC bridge header,
 *     then adds both to the Xcode project's Sources build phase so they
 *     are actually compiled into the app binary.
 *
 * IMPORTANT: Active only in native EAS builds.
 * Expo Go / web preview — Info.plist/entitlement config still applies but
 * NativeModules.FoodLoopSiriModule will be undefined; donateSiriActivity()
 * in lib/siriIntents.ts guards against that gracefully.
 */

const {
  withInfoPlist,
  withEntitlementsPlist,
  withXcodeProject,
  withDangerousMod,
} = require("@expo/config-plugins");
const path = require("path");
const fs = require("fs");

// ── Intent identifiers (must match lib/siriIntents.ts) ─────────────────────
const ACTIVITY_TYPES = [
  "life.foodloop.app.intent.ScoreQuery",
  "life.foodloop.app.intent.StartBreathwork",
  "life.foodloop.app.intent.StartCheckin",
  "life.foodloop.app.intent.LogFood",
];

// ── Step 1: Info.plist ──────────────────────────────────────────────────────
function addUserActivityTypes(config) {
  return withInfoPlist(config, (mod) => {
    mod.modResults.NSUserActivityTypes = ACTIVITY_TYPES;
    return mod;
  });
}

// ── Step 2: Entitlements ────────────────────────────────────────────────────
function addSiriEntitlement(config) {
  return withEntitlementsPlist(config, (mod) => {
    mod.modResults["com.apple.developer.siri"] = true;
    return mod;
  });
}

// ── Swift source files ──────────────────────────────────────────────────────
//
// RCTPromiseResolveBlock / RCTPromiseRejectBlock are Obj-C typedefs exposed
// to Swift via the module-bridging header that Expo / React Native generates
// automatically for managed workflows (imports React/RCTBridgeModule.h).
//
// Deep-link URLs map 1-to-1 with the expo-router screen paths the app already
// handles (foodloop:// scheme registered in app.json "scheme": "foodloop").
//
const SWIFT_SOURCE = `import Foundation
import Intents

@objc(FoodLoopSiriModule)
class FoodLoopSiriModule: NSObject {

  @objc static func requiresMainQueueSetup() -> Bool { false }

  // Called from JS: donateSiriActivity(type, title, userInfo)
  @objc func donateActivity(
    _ activityType: String,
    title: String,
    userInfo: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter _reject: @escaping RCTPromiseRejectBlock
  ) {
    // NSUserActivity must be mutated on the main thread.
    DispatchQueue.main.async {
      let activity = NSUserActivity(activityType: activityType)
      activity.title = title
      activity.userInfo = userInfo as? [AnyHashable: Any]
      activity.isEligibleForSearch = true
      activity.isEligibleForPrediction = true
      activity.persistentIdentifier =
        NSUserActivityPersistentIdentifier(activityType)

      // Deep-link URLs — expo-router resolves these via the foodloop:// scheme.
      // Paths match _layout.tsx and lib/siriIntents.ts deepLink values exactly.
      let deepLinks: [String: String] = [
        "life.foodloop.app.intent.ScoreQuery":     "foodloop:///score-detail",
        "life.foodloop.app.intent.StartBreathwork": "foodloop:///breathwork",
        "life.foodloop.app.intent.StartCheckin":   "foodloop:///checkin",
        "life.foodloop.app.intent.LogFood":        "foodloop:///pillar/fuel?tab=track"
      ]
      if let urlString = deepLinks[activityType],
         let url = URL(string: urlString) {
        activity.webpageURL = url
      }

      activity.becomeCurrent()
      resolve(nil)
    }
  }
}
`;

// ObjC bridge: exposes the Swift class to the React Native legacy bridge.
// Works with both Old Architecture and New Architecture interop layer.
const OBJC_BRIDGE = `#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(FoodLoopSiriModule, NSObject)

RCT_EXTERN_METHOD(
  donateActivity:(NSString *)activityType
  title:(NSString *)title
  userInfo:(NSDictionary *)userInfo
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

@end
`;

// ── Step 3: Write Swift + ObjC files to the iOS project folder ─────────────
function writeNativeFiles(config) {
  return withDangerousMod(config, [
    "ios",
    async (mod) => {
      const projectName = mod.modRequest.projectName ?? "FoodLoop";
      const targetDir = path.join(
        mod.modRequest.platformProjectRoot,
        projectName,
      );
      fs.mkdirSync(targetDir, { recursive: true });

      // Always overwrite so plugin changes are picked up on the next build.
      fs.writeFileSync(
        path.join(targetDir, "FoodLoopSiriModule.swift"),
        SWIFT_SOURCE,
        "utf8",
      );
      fs.writeFileSync(
        path.join(targetDir, "FoodLoopSiriModule.m"),
        OBJC_BRIDGE,
        "utf8",
      );

      return mod;
    },
  ]);
}

// ── Step 4: Register files in the Xcode project (Sources build phase) ───────
//
// Without this step the files exist on disk but are NOT compiled into the
// binary — NativeModules.FoodLoopSiriModule would be undefined at runtime
// and donateSiriActivity() would silently no-op on every build.
//
function addFilesToXcodeProject(config) {
  return withXcodeProject(config, (mod) => {
    const xcodeProject = mod.modResults;
    const projectName = mod.modRequest.projectName ?? "FoodLoop";

    // Find the main app target UUID — passing the project NAME string as the
    // third argument to addSourceFile triggers a getPBXVariantGroupByKey lookup
    // that crashes on freshly-generated Expo projects (xcode@3.0.1 bug).
    // Always pass the target UUID instead.
    const targets = xcodeProject.pbxNativeTargetSection();
    let mainTargetUuid;
    for (const [uuid, target] of Object.entries(targets)) {
      if (
        target &&
        typeof target === "object" &&
        target.name === projectName &&
        !uuid.endsWith("_comment")
      ) {
        mainTargetUuid = uuid;
        break;
      }
    }

    if (!mainTargetUuid) {
      console.warn(`[withSiriShortcuts] Could not find main target "${projectName}" — skipping addSourceFile`);
      return mod;
    }

    for (const filename of ["FoodLoopSiriModule.swift", "FoodLoopSiriModule.m"]) {
      const relPath = `${projectName}/${filename}`;
      try {
        // Check idempotency — skip if already registered
        const sources = xcodeProject.pbxSourcesBuildPhaseObj(mainTargetUuid);
        if (sources) {
          const alreadyAdded = (sources.files ?? []).some(
            (f) => f.comment && f.comment.includes(filename)
          );
          if (alreadyAdded) continue;
        }
        xcodeProject.addSourceFile(relPath, { target: mainTargetUuid }, mainTargetUuid);
      } catch (e) {
        console.warn(`[withSiriShortcuts] addSourceFile ${filename} failed (non-fatal): ${e.message}`);
      }
    }

    return mod;
  });
}

// ── Compose all modifications ───────────────────────────────────────────────
module.exports = function withSiriShortcuts(config) {
  config = addUserActivityTypes(config);
  config = addSiriEntitlement(config);
  config = writeNativeFiles(config);
  config = addFilesToXcodeProject(config);
  return config;
};
