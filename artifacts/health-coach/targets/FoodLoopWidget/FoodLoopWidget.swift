// FoodLoopWidget — WidgetKit extension
// Shows the deterministic Biological Score on the Home Screen and Lock Screen.
// Data is read from the App Group UserDefaults written by the main FoodLoop app.
// This target requires a native EAS build — it does NOT run in the Expo web preview.

import WidgetKit
import SwiftUI

// MARK: - Shared snapshot model (mirrors lib/widgetSnapshot.ts)

private let appGroupID = "group.com.foodloop.life"
private let snapshotKey = "foodloop_widget_snapshot"

struct WidgetSnapshot: Codable {
    var score: Int
    var category: String        // "Low" | "Fair" | "Good" | "Great" | "Peak"
    var limitingPillar: String  // "recover" | "move" | "fuel" | "mind"
    var limitingPillarLabel: String
    var bestAction: String
    var date: String            // ISO yyyy-MM-dd
    var updatedAt: Double       // Unix ms
}

func loadSnapshot() -> WidgetSnapshot? {
    guard let defaults = UserDefaults(suiteName: appGroupID),
          let data = defaults.data(forKey: snapshotKey),
          let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else {
        return nil
    }
    return snapshot
}

func placeholderSnapshot() -> WidgetSnapshot {
    WidgetSnapshot(
        score: 74,
        category: "Good",
        limitingPillar: "recover",
        limitingPillarLabel: "Recover",
        bestAction: "Schlaf verbessern",
        date: "2026-06-29",
        updatedAt: Date().timeIntervalSince1970 * 1000
    )
}

// MARK: - Timeline Provider

struct FoodLoopEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
}

struct FoodLoopProvider: TimelineProvider {
    func placeholder(in context: Context) -> FoodLoopEntry {
        FoodLoopEntry(date: Date(), snapshot: placeholderSnapshot())
    }

    func getSnapshot(in context: Context, completion: @escaping (FoodLoopEntry) -> Void) {
        let snap = loadSnapshot() ?? placeholderSnapshot()
        completion(FoodLoopEntry(date: Date(), snapshot: snap))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FoodLoopEntry>) -> Void) {
        let snap = loadSnapshot() ?? placeholderSnapshot()
        let entry = FoodLoopEntry(date: Date(), snapshot: snap)
        // Refresh every 30 minutes; the app also calls WidgetCenter.reloadAll()
        // after every check-in or food log, so the interval is just a safety net.
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
        let timeline = Timeline(entries: [entry], policy: .after(nextRefresh))
        completion(timeline)
    }
}

// MARK: - Pillar accent (strictly grayscale)

private func pillarIcon(_ key: String) -> String {
    switch key {
    case "recover": return "moon.fill"
    case "move":    return "figure.run"
    case "fuel":    return "leaf.fill"
    case "mind":    return "brain.head.profile"
    default:        return "circle.fill"
    }
}

private func categoryGray(_ category: String) -> Color {
    switch category {
    case "Peak":  return Color(white: 0.05)
    case "Great": return Color(white: 0.18)
    case "Good":  return Color(white: 0.30)
    case "Fair":  return Color(white: 0.50)
    default:      return Color(white: 0.65)
    }
}

// MARK: - Small Widget (systemSmall) — Score + Category

struct SmallWidgetView: View {
    let entry: FoodLoopEntry

    var body: some View {
        ZStack {
            Color.white
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 4) {
                    Circle()
                        .fill(Color.black)
                        .frame(width: 6, height: 6)
                    Text("FOODLOOP")
                        .font(.system(size: 8, weight: .bold, design: .rounded))
                        .tracking(1.2)
                        .foregroundColor(Color(white: 0.5))
                }
                Spacer()
                Text("\(entry.snapshot.score)")
                    .font(.system(size: 52, weight: .black, design: .rounded))
                    .foregroundColor(categoryGray(entry.snapshot.category))
                    .minimumScaleFactor(0.7)
                    .lineLimit(1)
                Text(entry.snapshot.category.uppercased())
                    .font(.system(size: 10, weight: .semibold, design: .rounded))
                    .tracking(1.0)
                    .foregroundColor(Color(white: 0.45))
            }
            .padding(14)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

// MARK: - Medium Widget (systemMedium) — Score + Limiting Pillar + Best Action

struct MediumWidgetView: View {
    let entry: FoodLoopEntry

    var body: some View {
        ZStack {
            Color.white
            VStack(alignment: .leading, spacing: 0) {
                // Header
                HStack(spacing: 5) {
                    Circle()
                        .fill(Color.black)
                        .frame(width: 6, height: 6)
                    Text("FOODLOOP")
                        .font(.system(size: 8, weight: .bold, design: .rounded))
                        .tracking(1.2)
                        .foregroundColor(Color(white: 0.5))
                    Spacer()
                    Text(entry.snapshot.date)
                        .font(.system(size: 8, weight: .regular))
                        .foregroundColor(Color(white: 0.65))
                }
                .padding(.bottom, 10)

                HStack(alignment: .bottom, spacing: 12) {
                    // Score
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(entry.snapshot.score)")
                            .font(.system(size: 48, weight: .black, design: .rounded))
                            .foregroundColor(categoryGray(entry.snapshot.category))
                        Text(entry.snapshot.category.uppercased())
                            .font(.system(size: 9, weight: .semibold, design: .rounded))
                            .tracking(1.0)
                            .foregroundColor(Color(white: 0.45))
                    }

                    Spacer()

                    // Right column: limiting pillar + action
                    VStack(alignment: .trailing, spacing: 8) {
                        // Limiting pillar chip
                        HStack(spacing: 4) {
                            Image(systemName: pillarIcon(entry.snapshot.limitingPillar))
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundColor(Color(white: 0.3))
                            Text(entry.snapshot.limitingPillarLabel.uppercased())
                                .font(.system(size: 9, weight: .semibold, design: .rounded))
                                .tracking(0.8)
                                .foregroundColor(Color(white: 0.3))
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color(white: 0.93))
                        .cornerRadius(8)

                        // Best action
                        Text(entry.snapshot.bestAction)
                            .font(.system(size: 11, weight: .medium))
                            .foregroundColor(Color(white: 0.25))
                            .multilineTextAlignment(.trailing)
                            .lineLimit(2)
                    }
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

// MARK: - Lock Screen Circular (accessoryCircular)

struct CircularLockScreenView: View {
    let entry: FoodLoopEntry

    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 1) {
                Text("\(entry.snapshot.score)")
                    .font(.system(size: 20, weight: .black, design: .rounded))
                    .minimumScaleFactor(0.7)
                Text("BIO")
                    .font(.system(size: 7, weight: .bold, design: .rounded))
                    .tracking(0.8)
                    .opacity(0.6)
            }
        }
        .widgetLabel {
            Text(entry.snapshot.category)
                .font(.system(size: 10, weight: .semibold))
        }
    }
}

// MARK: - Lock Screen Rectangular (accessoryRectangular)

struct RectangularLockScreenView: View {
    let entry: FoodLoopEntry

    var body: some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 1) {
                Text("Biological Score")
                    .font(.system(size: 9, weight: .regular))
                    .opacity(0.6)
                Text("\(entry.snapshot.score) · \(entry.snapshot.category)")
                    .font(.system(size: 14, weight: .black, design: .rounded))
            }
            Spacer()
            Image(systemName: pillarIcon(entry.snapshot.limitingPillar))
                .font(.system(size: 16, weight: .semibold))
                .opacity(0.55)
        }
    }
}

// MARK: - Lock Screen Inline (accessoryInline)

struct InlineLockScreenView: View {
    let entry: FoodLoopEntry

    var body: some View {
        Label {
            Text("Score \(entry.snapshot.score) · \(entry.snapshot.category)")
        } icon: {
            Image(systemName: "waveform.path.ecg")
        }
    }
}

// MARK: - Widget Configuration

struct FoodLoopWidgetEntryView: View {
    @Environment(\.widgetFamily) var family
    let entry: FoodLoopEntry

    var body: some View {
        switch family {
        case .systemSmall:
            SmallWidgetView(entry: entry)
        case .systemMedium:
            MediumWidgetView(entry: entry)
        case .accessoryCircular:
            CircularLockScreenView(entry: entry)
        case .accessoryRectangular:
            RectangularLockScreenView(entry: entry)
        case .accessoryInline:
            InlineLockScreenView(entry: entry)
        default:
            SmallWidgetView(entry: entry)
        }
    }
}

struct FoodLoopWidget: Widget {
    let kind: String = "FoodLoopWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: FoodLoopProvider()) { entry in
            FoodLoopWidgetEntryView(entry: entry)
                .widgetURL(URL(string: "foodloop://score-detail"))
        }
        .configurationDisplayName("Biological Score")
        .description("Dein täglicher FoodLoop Biological Score auf dem Home- und Sperrbildschirm.")
        .supportedFamilies([
            .systemSmall,
            .systemMedium,
            .accessoryCircular,
            .accessoryRectangular,
            .accessoryInline,
        ])
    }
}
