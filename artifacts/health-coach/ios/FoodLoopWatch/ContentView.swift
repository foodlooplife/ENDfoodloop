// ContentView.swift — watchOS App main view
// Receives score snapshots from the iPhone via WatchConnectivity.
// Falls back to locally-persisted snapshot (Watch UserDefaults) if no live session.

import SwiftUI
import WatchKit
import ClockKit

private func pillarIcon(_ key: String) -> String {
    switch key {
    case "recover": return "moon.fill"
    case "move":    return "figure.run"
    case "fuel":    return "leaf.fill"
    case "mind":    return "brain.head.profile"
    default:        return "circle.fill"
    }
}

private func categoryColor(_ cat: String) -> Color {
    switch cat {
    case "Peak":  return Color(white: 0.05)
    case "Great": return Color(white: 0.18)
    case "Good":  return Color(white: 0.30)
    case "Fair":  return Color(white: 0.50)
    default:      return Color(white: 0.65)
    }
}

struct ContentView: View {
    @ObservedObject private var connectivity = WatchConnectivityManager.shared

    private var current: WatchSnapshot {
        connectivity.snapshot ?? WatchSnapshot(
            score: 0,
            category: "–",
            limitingPillar: "recover",
            limitingPillarLabel: "–",
            bestAction: "FoodLoop App öffnen",
            date: "–",
            updatedAt: 0
        )
    }

    private var hasData: Bool { connectivity.snapshot != nil }

    var body: some View {
        NavigationView {
            ScrollView {
                content
                    .padding(.horizontal, 4)
            }
        }
    }

    private var content: some View {
            VStack(spacing: 10) {
                if !hasData {
                    // Placeholder until iPhone sends first snapshot
                    VStack(spacing: 6) {
                        Image(systemName: "iphone.and.arrow.forward")
                            .font(.system(size: 28))
                            .foregroundColor(.secondary)
                        Text("FoodLoop öffnen")
                            .font(.system(size: 12, weight: .semibold))
                        Text("Score wird nach erstem App-Start angezeigt")
                            .font(.system(size: 10))
                            .foregroundColor(.secondary)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.top, 16)
                } else {
                    // Score hero
                    VStack(spacing: 2) {
                        Text("BIOLOGICAL SCORE")
                            .font(.system(size: 8, weight: .semibold, design: .rounded))
                            .tracking(1.0)
                            .foregroundColor(.secondary)

                        Text("\(current.score)")
                            .font(.system(size: 52, weight: .black, design: .rounded))
                            .foregroundColor(categoryColor(current.category))
                            .minimumScaleFactor(0.7)

                        Text(current.category.uppercased())
                            .font(.system(size: 10, weight: .bold, design: .rounded))
                            .tracking(1.2)
                            .foregroundColor(.secondary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.top, 4)

                    Divider().opacity(0.2)

                    // Limiting pillar
                    HStack(spacing: 6) {
                        Image(systemName: pillarIcon(current.limitingPillar))
                            .font(.system(size: 13))
                            .foregroundColor(Color(white: 0.4))
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Fokus")
                                .font(.system(size: 9))
                                .foregroundColor(.secondary)
                            Text(current.limitingPillarLabel)
                                .font(.system(size: 13, weight: .semibold))
                        }
                        Spacer()
                    }
                    .padding(.horizontal, 4)

                    // Best action
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Beste Aktion")
                            .font(.system(size: 9))
                            .foregroundColor(.secondary)
                        Text(current.bestAction)
                            .font(.system(size: 12, weight: .medium))
                            .lineLimit(3)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 4)
                    .padding(.vertical, 6)
                    .background(Color(white: 0.12))
                    .cornerRadius(8)

                    // Date footer
                    if !current.date.isEmpty && current.date != "–" {
                        Text(current.date)
                            .font(.system(size: 9))
                            .foregroundColor(Color(white: 0.45))
                            .padding(.top, 2)
                    }
                }

                // Quick Check-in — start a 3-tap check-in from the wrist.
                NavigationLink {
                    QuickCheckinView()
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "checkmark.circle")
                            .font(.system(size: 13))
                        Text("Quick Check-in")
                            .font(.system(size: 13, weight: .semibold))
                    }
                    .foregroundColor(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .background(Color(white: 0.22))
                    .cornerRadius(10)
                }
                .buttonStyle(PlainButtonStyle())
                .padding(.top, 6)
            }
    }
}
