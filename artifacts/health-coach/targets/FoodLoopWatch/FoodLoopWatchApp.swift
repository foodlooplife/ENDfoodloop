// FoodLoopWatch — watchOS App
// Zeigt den Biological Score am Ziffernblatt und als Komplikation.
// Liest den Snapshot aus der App Group UserDefaults — rechnet NICHTS neu.
// Erfordert einen nativen EAS-Build; läuft NICHT im Web-Preview.

import SwiftUI
import WatchKit
import WidgetKit
import ClockKit

@main
struct FoodLoopWatchApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
