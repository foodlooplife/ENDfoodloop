// WatchConnectivityManager.swift — WatchConnectivity receiver for the Apple Watch app
//
// The iPhone sends the Biological Score snapshot via WCSession.updateApplicationContext().
// This manager activates the WCSession on the Watch and delivers the latest context
// to any listener. It also writes the snapshot to the Watch's local UserDefaults so
// the complication can read it when the Watch wakes up.
//
// Data flow:
//   iPhone (WidgetBridgeModule.swift)
//     └──▶ WCSession.updateApplicationContext(snapshot)
//             └──▶ Watch receives session(_:didReceiveApplicationContext:)
//                     ├──▶ publishes to ConnectivityManager.snapshot (live view update)
//                     └──▶ writes to UserDefaults.standard (complication fallback)
//                             └──▶ CLKComplicationServer.reloadTimelines()

import Foundation
import WatchConnectivity

private let WATCH_SNAPSHOT_KEY = "foodloop_watch_snapshot"

struct WatchSnapshot: Codable {
    var score: Int
    var category: String
    var limitingPillar: String
    var limitingPillarLabel: String
    var bestAction: String
    var date: String
    var updatedAt: Double
}

/// Shared singleton. Activates the WCSession and delivers score snapshots
/// from the companion iPhone app to the Watch UI and complications.
final class WatchConnectivityManager: NSObject, ObservableObject, WCSessionDelegate {

    static let shared = WatchConnectivityManager()

    @Published var snapshot: WatchSnapshot? = WatchConnectivityManager.loadLocal()

    private override init() {
        super.init()
        activateSession()
    }

    // MARK: - Session

    private func activateSession() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        session.delegate = self
        session.activate()
    }

    // MARK: - WCSessionDelegate

    func session(_ session: WCSession,
                 activationDidCompleteWith activationState: WCSessionActivationState,
                 error: Error?) {}

    /// Called when the iPhone app calls updateApplicationContext(_:).
    /// This is the primary channel for score snapshot delivery.
    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        DispatchQueue.main.async {
            if let snap = Self.decode(applicationContext) {
                self.snapshot = snap
                Self.saveLocal(snap)
                Self.reloadComplications()
            }
        }
    }

    /// Called when the iPhone sends an immediate userInfo transfer.
    /// Used as a fallback when the user initiates a check-in while the Watch is awake.
    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        DispatchQueue.main.async {
            if let snap = Self.decode(userInfo) {
                self.snapshot = snap
                Self.saveLocal(snap)
                Self.reloadComplications()
            }
        }
    }

    // MARK: - Local persistence (Watch-side, for complications)

    static func loadLocal() -> WatchSnapshot? {
        guard let data = UserDefaults.standard.data(forKey: WATCH_SNAPSHOT_KEY),
              let snap = try? JSONDecoder().decode(WatchSnapshot.self, from: data)
        else { return nil }
        return snap
    }

    static func saveLocal(_ snap: WatchSnapshot) {
        if let data = try? JSONEncoder().encode(snap) {
            UserDefaults.standard.set(data, forKey: WATCH_SNAPSHOT_KEY)
        }
    }

    // MARK: - Helpers

    static func decode(_ dict: [String: Any]) -> WatchSnapshot? {
        guard let data = try? JSONSerialization.data(withJSONObject: dict),
              let snap = try? JSONDecoder().decode(WatchSnapshot.self, from: data)
        else { return nil }
        return snap
    }

    static func reloadComplications() {
        if #available(watchOS 7.0, *) {
            CLKComplicationServer.sharedInstance().activeComplications?.forEach {
                CLKComplicationServer.sharedInstance().reloadTimeline(for: $0)
            }
        }
    }
}
