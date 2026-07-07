import Foundation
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
