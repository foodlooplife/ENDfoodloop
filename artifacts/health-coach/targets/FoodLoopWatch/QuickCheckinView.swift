// QuickCheckinView.swift — watchOS Quick Check-in
//
// A minimal 3-tap check-in the user can complete directly on the wrist:
//   1. Erholung (Recovery) 1–5  — Digital Crown picker
//   2. Stimmung (Mood)     1–5  — Digital Crown picker
//   3. Bestätigen (Confirm)
//
// On confirm the payload is written to the shared App Group UserDefaults under
// `foodloop_pending_checkin`. The phone app consumes it via WidgetBridgeModule
// the next time it foregrounds and applies it through the normal setCheckin path
// in FoodLoopContext. The Watch never recomputes the score — it only records the
// two subjective inputs.
//
// Strictly monochrome (grayscale), same visual language as the rest of FoodLoop.

import SwiftUI
import WatchKit

private let APP_GROUP_ID = "group.com.foodloop.life"
private let PENDING_CHECKIN_KEY = "foodloop_pending_checkin"

struct QuickCheckinView: View {
    @Environment(\.presentationMode) private var presentationMode

    @State private var recovery: Int = 3
    @State private var mood: Int = 3
    @State private var submitted = false

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                if submitted {
                    confirmation
                } else {
                    header
                    scalePicker(
                        title: "ERHOLUNG",
                        value: $recovery,
                        lowLabel: "Müde",
                        highLabel: "Frisch"
                    )
                    scalePicker(
                        title: "STIMMUNG",
                        value: $mood,
                        lowLabel: "Tief",
                        highLabel: "Top"
                    )
                    submitButton
                }
            }
            .padding(.horizontal, 4)
            .padding(.bottom, 8)
        }
        .navigationTitle("Check-in")
    }

    // MARK: - Pieces

    private var header: some View {
        Text("Wie fühlst du dich gerade?")
            .font(.system(size: 12, weight: .medium))
            .foregroundColor(.secondary)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .padding(.top, 2)
    }

    private func scalePicker(
        title: String,
        value: Binding<Int>,
        lowLabel: String,
        highLabel: String
    ) -> some View {
        VStack(spacing: 2) {
            Text(title)
                .font(.system(size: 9, weight: .semibold, design: .rounded))
                .tracking(1.0)
                .foregroundColor(.secondary)

            // watchOS Picker is Digital-Crown driven by default.
            Picker("", selection: value) {
                ForEach(1...5, id: \.self) { n in
                    Text("\(n)")
                        .font(.system(size: 20, weight: .bold, design: .rounded))
                        .foregroundColor(.white)
                        .tag(n)
                }
            }
            .labelsHidden()
            .frame(height: 48)

            HStack {
                Text(lowLabel)
                    .font(.system(size: 8))
                    .foregroundColor(Color(white: 0.5))
                Spacer()
                Text(highLabel)
                    .font(.system(size: 8))
                    .foregroundColor(Color(white: 0.5))
            }
            .padding(.horizontal, 2)
        }
        .padding(.vertical, 6)
        .padding(.horizontal, 6)
        .background(Color(white: 0.12))
        .cornerRadius(10)
    }

    private var submitButton: some View {
        Button(action: submit) {
            Text("Bestätigen")
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(.black)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(Color(white: 0.85))
                .cornerRadius(10)
        }
        .buttonStyle(PlainButtonStyle())
        .padding(.top, 4)
    }

    private var confirmation: some View {
        VStack(spacing: 8) {
            Image(systemName: "checkmark.circle.fill")
                .font(.system(size: 34))
                .foregroundColor(.white)
            Text("Check-in gespeichert")
                .font(.system(size: 13, weight: .semibold))
            Text("Wird beim nächsten Öffnen der App übernommen")
                .font(.system(size: 10))
                .foregroundColor(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 20)
    }

    // MARK: - Persist to App Group

    private func submit() {
        let payload: [String: Any] = [
            "recovery": recovery,
            "mood": mood,
            // milliseconds — matches the JS DailyCheckin.at convention (Date.now()).
            "at": Date().timeIntervalSince1970 * 1000.0,
            "source": "watch",
        ]

        if let defaults = UserDefaults(suiteName: APP_GROUP_ID),
           let data = try? JSONSerialization.data(withJSONObject: payload) {
            defaults.set(data, forKey: PENDING_CHECKIN_KEY)
        }

        WKInterfaceDevice.current().play(.success)
        withAnimation { submitted = true }

        DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) {
            presentationMode.wrappedValue.dismiss()
        }
    }
}
