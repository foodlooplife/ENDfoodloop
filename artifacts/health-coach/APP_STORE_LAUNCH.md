# FoodLoop — App Store Launch Package

This document covers everything needed to submit FoodLoop to the Apple App Store:
**Privacy Labels · Store Metadata · Screenshot Plan · Pre-Submission Checklist**.

For the build & TestFlight upload workflow see **[EAS_BUILD.md](./EAS_BUILD.md)**.

---

## 1. App Privacy Labels (Privacy Nutrition Labels)

Apple requires you to declare every data type the app collects in App Store Connect under
**App Privacy → Data Types**. The table below maps FoodLoop's real data processing (as
implemented in `artifacts/api-server/src/routes/privacy.ts` and the Consent blocks A–G/J)
to the required Apple categories.

### 1a. Data types declared in App Store Connect

| Apple Category | Data Type | Collected? | Linked to Identity | Used for Tracking | Primary Purpose(s) |
|---|---|---|---|---|---|
| **Health & Fitness** | Health | ✅ Yes | ✅ Yes (per-user, server-stored) | ❌ No | App Functionality |
| **Health & Fitness** | Fitness | ✅ Yes | ✅ Yes | ❌ No | App Functionality |
| **Location** | Coarse Location | ✅ Yes (on-demand only) | ❌ No (not stored) | ❌ No | App Functionality (Connect partner search) |
| **Identifiers** | User ID | ✅ Yes | ✅ Yes | ❌ No | App Functionality, Account Management |
| **Contact Info** | Email Address | ✅ Yes | ✅ Yes | ❌ No | Account Management |
| **Contact Info** | Name | ✅ Yes | ✅ Yes | ❌ No | Account Management |
| **Usage Data** | Product Interaction | ✅ Yes (Consent G only) | ❌ No (anonymized) | ❌ No | Analytics |
| **Diagnostics** | Crash Data | ✅ Yes (Consent G only) | ❌ No | ❌ No | App Functionality |
| **Purchases** | Purchase History | ✅ Yes | ✅ Yes | ❌ No | App Functionality, Account Management |
| **Audio Data** | — | ❌ No | — | — | (Microphone used locally for voice input; no audio stored server-side) |

> **Tracking**: FoodLoop does **not** use data to track users across third-party apps/websites and does **not** share data with data brokers. Answer **No** to the "Do you use data for tracking?" question in App Store Connect.

### 1b. Per-type detail answers (App Store Connect wizard)

**Health — collected, linked to identity, not tracked**
- Purpose: **App Functionality** — used to compute the Biological Score
- Consent block: B (health data processing). Users revoke via Privacy Center → consent B.
- Data: sleep duration, heart rate, HRV, steps, active calories, VO₂max, weight, body fat %
- Storage: EU servers, deleted within 30 days of account deletion

**Fitness — collected, linked to identity, not tracked**
- Purpose: **App Functionality** — Move pillar (load, ACWR, training calibration)
- Same consent block B and retention as Health above

**Coarse Location — collected, NOT linked to identity, not tracked**
- Purpose: **App Functionality** — Connect tab partner search ("near me")
- Collected only on explicit user action (tapping location chip); not persisted on server
- If you prefer to avoid declaring location at all: remove the location chip from Connect
  (the rest of Connect works without it). For the current build, declare it.

**User ID — collected, linked to identity, not tracked**
- Purpose: **App Functionality, Account Management** — Clerk auth, consent gating

**Email Address — collected, linked to identity, not tracked**
- Purpose: **Account Management** — Clerk auth, transactional mail (Resend, verified domain foodloop.life)

**Name — collected, linked to identity, not tracked**
- Purpose: **Account Management** — display name in profile

**Product Interaction (Usage Data) — collected, NOT linked to identity, not tracked**
- Purpose: **Analytics** — PostHog event stream (Consent G, default OFF, anonymized)
- Only collected when user has granted Consent block G (anonymous_research)
- No health values in any analytics event (enforced by compile-time denylist in `lib/analytics.ts`)

**Crash Data (Diagnostics) — collected, NOT linked to identity, not tracked**
- Purpose: **App Functionality** — Sentry HTTP transport (Consent G; no `@sentry/node` SDK used)

**Purchase History — collected, linked to identity, not tracked**
- Purpose: **App Functionality, Account Management** — Shop purchases, reward redemptions
  stored in `purchases` table

### 1c. What NOT to declare

| Item | Reason |
|---|---|
| Financial Info (payment method) | Payments processed by Stripe/external; card details never touch FoodLoop servers |
| Audio | Microphone used locally for voice-to-text; no audio stored or transmitted |
| Photos/Videos | Camera used locally for barcode scan + food photo; raw image not stored server-side |
| Contacts | Not accessed |
| Browsing History | Not accessed |
| Search History | Food search queries are ephemeral and not stored |
| Sensitive Info | No biometric identifiers, political views, etc. stored beyond the health metrics declared above |

### 1d. HealthKit justification (required for App Review)

In the **App Review Information → Notes** field (and App Store Connect → App Information →
"Provide further details about your use of health data"), state:

> FoodLoop uses HealthKit read-only to import sleep, heart rate, HRV, steps, and activity
> data for the sole purpose of computing the in-app Biological Score and personalised health
> recommendations. No HealthKit data is shared with third parties, used for advertising, or
> sold. Users control which data types to share via the standard iOS Health permission dialog
> and can revoke access at any time in iOS Settings → Health → Apps → FoodLoop.

---

## 2. App Store Metadata (German, iOS)

Fill these into App Store Connect → **My Apps → FoodLoop → App Store → App Information / Version Information**.

### 2a. Core fields

| Field | Value | Char limit |
|---|---|---|
| **Name** | `FoodLoop` | 30 |
| **Subtitle** | `Dein KI-Gesundheitscoach` | 30 |
| **Bundle ID** | `com.foodloop.life` | — |
| **Primary Category** | Health & Fitness | — |
| **Secondary Category** | Lifestyle | — |
| **Content Rating** | 4+ (no objectionable content) | — |
| **Copyright** | `© 2026 FoodLoop GmbH` | — |
| **Support URL** | `https://foodloop.life/api/legal/support` | — |
| **Marketing URL** | `https://foodloop.life` | — |
| **Privacy Policy URL** | `https://foodloop.life/api/legal/privacy` | — |

### 2b. Keywords (100 characters total, comma-separated)

```
Gesundheit,KI Coach,Schlaf,HRV,Ernährung,Score,Fitness,Biohacking,Wohlbefinden,Tracking
```

> Tip: Apple treats the App Name + Subtitle as additional keyword sources; do not repeat
> words from Name/Subtitle in the keyword field.

### 2c. App Description (DE, max 4,000 characters)

```
FoodLoop – Dein persönlicher KI-Gesundheitscoach

Verstehe deinen Körper wie nie zuvor. FoodLoop verwandelt deine täglichen Gesundheits­daten – Schlaf, Herzfrequenz, HRV, Bewegung und Ernährung – in einen einzigen, ehrlichen **Biological Score** und zeigt dir genau, was heute zählt.

— Biological Score & Digital Twin —
Ein deterministi­scher Algorithmus berechnet deinen Score aus echten Messdaten. Kein Schätzen, kein Raten. Der interaktive Digital-Twin visualisiert deinen Körperzustand in Echtzeit und zeigt, welcher der vier Säulen heute deine Energie limitiert.

— KI-Coach —
Unser KI-Coach erklärt deinen Score, beantwortet Gesundheitsfragen und passt Empfehlungen täglich neu an – abgesichert durch eine medizinische Sicherheitsschicht. Alle KI-Antworten basieren auf deinen echten Metriken, nicht auf allgemeinen Tipps.

— Vier Säulen deiner Gesundheit —
• Recover: Schlafphasen, HRV-Fingerabdruck, Readiness, Wind-Down-Plan
• Move: Belastungssteuerung, ACWR, VO₂max, Verletzungsrisiko
• Fuel: Makros, Mikronährstoffe, Meal Planner, Metabolismus-Fingerprint, Barcode-Scanner
• Mind: Kognitive Prognose, Burnout-Risiko, Meditation, Atemübungen

— Täglich wirksam —
Check-in in 15 Sekunden, der deinen Score sofort aktualisiert. Protokoll-Player mit geführten Atem­sessions. Tagesablauf­plan, der sich am schwächsten Pillar ausrichtet.

— Privatsphäre by Design —
Sieben granulare Consent-Blöcke – du entscheidest, welche Daten verarbeitet werden. Vollständiger DSGVO-Datenexport und Konto-Löschung direkt in der App. Keine Weitergabe von Gesundheitsdaten an Dritte.

— Connect & Shop —
Finde passende Gesundheitspartner in deiner Nähe (Loop-Match-Algorithmus), buche Sessions direkt und entdecke evidenzbasierte Produkte, die zu deinem aktuellen Score passen.

Kompatibel mit Apple Health. Für iPhone optimiert.

Die App ist kein Medizinprodukt und ersetzt keine ärztliche Beratung.
```

### 2d. What's New (Version 1.0)

```
Erste Version von FoodLoop: Biological Score, KI-Coach, Digital Twin, vier Gesundheits-Säulen (Recover · Move · Fuel · Mind), Connect, Shop und vollständiges Privacy Center.
```

### 2e. Age Rating questionnaire answers

| Question | Answer |
|---|---|
| Cartoon or fantasy violence | None |
| Realistic violence | None |
| Sexual content / nudity | None |
| Profanity / crude humor | None |
| Alcohol, tobacco, or drug use | None |
| Horror / fear themes | None |
| Medical / treatment information | Infrequent/Mild |
| Gambling | None |

→ **Resulting rating: 4+**

---

## 3. Screenshot Plan

Apple requires screenshots for specific device classes. All must be taken from an actual
simulator or device build (not from the Expo web preview).

### 3a. Required device classes

| Slot | Device | Resolution | Required? |
|---|---|---|---|
| iPhone 6.9″ | iPhone 16 Pro Max | 1320 × 2868 px | **Required** (largest class) |
| iPhone 6.7″ | iPhone 14 Plus / 15 Plus | 1284 × 2778 px | Required if 6.9″ not used as fallback |
| iPhone 6.5″ | iPhone 11 Pro Max / Xs Max | 1242 × 2688 px | Required if no 6.9″ |
| iPhone 5.5″ | iPhone 8 Plus | 1242 × 2208 px | Required (fallback for older devices) |
| iPad 13″ | iPad Pro 13″ M4 | 2064 × 2752 px | Required if app supports iPad (currently `supportsTablet: false`) |

> Since `supportsTablet` is `false` in `app.json`, **iPad screenshots are not required**.
> You need: **6.9″ + 5.5″** (minimum). Upload 6.9″ first; App Store Connect uses it as
> the fallback for all modern iPhones if 6.7″ and 6.5″ are absent.

### 3b. Screens to capture (priority order)

Aim for **6–10 screenshots** per device class. Recommended sequence:

| # | Screen | Route | Key message |
|---|---|---|---|
| 1 | Today — Digital Twin hero | `/(tabs)/` | "Dein Körperstatus auf einen Blick" |
| 2 | Score Detail — Score ring + Verlauf | `/score-detail` | "Dein Biological Score erklärt" |
| 3 | AI Coach — streaming reply | `/(tabs)/coach` | "Dein KI-Coach antwortet live" |
| 4 | Recover Pillar — Schlaf + HRV | `/pillar/recover` | "Schlaf & Readiness im Detail" |
| 5 | Fuel — Makro-Tracker + Barcode | `/pillar/fuel` (Track tab) | "Ernährung tracken leicht gemacht" |
| 6 | Daily Check-in — live score preview | `/checkin` | "15-Sekunden-Check-in, echter Score" |
| 7 | Connect — Partner-Karte + LoopMatch | `/(tabs)/discover` | "Passende Partner in deiner Nähe" |
| 8 | Privacy Center — Consent-Blöcke | `/(tabs)/profile` → Datenschutz | "Datenschutz by Design" |

Optional additions:
- Move Pillar — Load curve + ACWR chart (`/pillar/move`)
- Protocol Player — Atemübung in Gange (`/protocol/[id]`)
- Wallet — Rewards & Budget (`/wallet`)

### 3c. How to produce screenshots reproducibly

**Step 1 — Build a production simulator binary**

```bash
cd artifacts/health-coach
eas build --platform ios --profile production --local
# Or for a quick simulator build (faster, no signing required):
npx expo run:ios --configuration Release
```

**Step 2 — Open in Xcode Simulator**

1. Open Xcode → Window → Devices and Simulators.
2. Add an **iPhone 16 Pro Max** and an **iPhone 8 Plus** simulator if not present.
3. Drag the `.app` bundle onto the simulator.

**Step 3 — Navigate to each screen and capture**

```bash
# In Terminal while simulator is running:
xcrun simctl io booted screenshot ~/Desktop/foodloop_01_today.png
```

Or use **⌘S** in the Simulator app (File → Save Screen) for a one-off capture.

**Step 4 — Optional: add framing / caption overlays**

Use [Fastlane Frameit](https://docs.fastlane.tools/actions/frameit/) or a design tool
(Figma, Sketch) to add device frames and German caption overlays. Keep captions short
(≤ 30 characters) and placed in the top or bottom 20 % of the image.

**Step 5 — Upload in App Store Connect**

App Store Connect → Your App → iOS App → Version → **Screenshots**.
Drag screenshots in order; the first image is the one shown in search results.

### 3d. Screenshot guidelines

- Language: **German UI only** — the app is already German.
- No device status bar showing low battery, carrier name, or VPN indicator. Use
  `xcrun simctl status_bar booted override --time "9:41" --batteryState charged --batteryLevel 100`
  to set a clean status bar before capturing.
- No personal data visible: use the seeded demo user (Anna), which is the default.
- All screenshots must reflect the actual build — no mocked UI.

---

## 4. Pre-Submission Review Checklist

Work through this list **before** pressing "Submit for Review" in App Store Connect.

### 4a. Build & Upload

- [x] `app.json` `version` and `ios.buildNumber` bumped (buildNumber must be unique per upload) — `ios.buildNumber` is now `"3"`, `android.versionCode` is now `2`; bump `ios.buildNumber` again by 1 before every subsequent upload
- [ ] Production EAS build succeeded: `eas build -p ios --profile production`
- [ ] Build uploaded to App Store Connect: `eas submit -p ios --profile production` (after filling `eas.json` submit credentials)
- [ ] Build shows status **"Ready for submission"** in App Store Connect → TestFlight

### 4b. TestFlight internal testing

- [ ] At least one internal tester has installed the build via TestFlight and confirmed:
  - App launches, onboarding completes, score is visible
  - Check-in saves and score updates
  - Privacy Center consent toggles work
  - Account deletion works (test with a throwaway account)
- [ ] No crashes in the Xcode Organizer / TestFlight crash reports

### 4c. App Store Connect metadata

- [ ] Name, Subtitle, Description, Keywords filled (Section 2 of this document)
- [ ] Screenshots uploaded for iPhone 6.9″ and iPhone 5.5″ (Section 3)
- [x] Privacy Policy URL resolves publicly: `https://foodloop.life/api/legal/privacy`
- [x] Support URL resolves: `https://foodloop.life/api/legal/support` (served by `legalRouter`, same pattern as `/privacy` and `/terms`)
- [ ] Age Rating questionnaire submitted (result: 4+)
- [ ] Copyright line filled: `© 2026 FoodLoop GmbH`

### 4d. App Privacy (Privacy Nutrition Labels)

- [ ] All data types declared in App Store Connect → App Privacy — manual ASC dashboard step; the mapping to fill in is ready in Section 1 of this document and matches the current codebase (re-verified against `privacy.ts` and the consent blocks)
- [ ] "Do you use data for tracking?" answered **No** — manual ASC step; correct per Section 1, no tracking SDKs are present in the app
- [ ] HealthKit usage justification entered in App Review Notes — manual ASC step; wording is ready in Section 1d

### 4e. Account deletion path (Apple requirement since 2022)

Apple requires apps with accounts to offer in-app account deletion.

- ✅ Path exists: **Profile → Privacy Center → Konto löschen** → calls `DELETE /api/privacy/account`
- [ ] Test this path end-to-end with a real account on a real device before submission (code-level review only was performed here)
- [x] Confirm the deletion cascade removes all health data — re-verified: `DELETE /api/privacy/account` deletes the `users` row, and every dependent table (health metrics, scores, consents, purchases, audit log, bookings, community content, etc.) declares an `onDelete: "cascade"` foreign key back to `usersTable`, so deletion is self-propagating with no manual per-table cleanup needed

### 4f. Demo / Review account

Apple reviewers cannot create a real HealthKit environment, so they will test the app
with the seeded demo data.

**Recommended path — no credentials needed.** The login screen has a public
**"Demo-Konto ansehen"** link (`app/(auth)/index.tsx`, `handleDemo`) that works with
zero setup: it flips `demoMode` in `FoodLoopContext` and loads the full seeded 90-day
demo dataset immediately — no Clerk account, email, or password required, and nothing
to keep in sync across environments. This has been verified to work as long as
`EXPO_PUBLIC_DEMO_EMAIL` / `EXPO_PUBLIC_DEMO_PASSWORD` are **not** set (the current
state of this project — confirmed via the environment/secrets store), since the code
short-circuits straight to local demo mode whenever those two env vars are empty.

Provide these values in the **App Review Information** section:

| Field | Value |
|---|---|
| Sign-in required | No |
| Notes | "No account is required to review this app. On the welcome screen, tap 'Demo-Konto ansehen' at the bottom to instantly load a fully-functional seeded 90-day health demo for user 'Anna' — this exercises every feature (Biological Score, AI Coach, Digital Twin, all four pillars, Connect, Shop, Privacy Center). HealthKit prompts may appear but can be dismissed; the demo data remains fully functional without granting HealthKit access. The AI Coach requires an internet connection and falls back to a deterministic offline mode if unavailable." |

**Alternative — real Clerk demo account.** If you would rather give reviewers an actual
email/password login instead (e.g. because "Sign-in required: No" raises questions),
create a real Clerk user for `demo@foodloop.life` with a stable password in the Clerk
dashboard, then set both `EXPO_PUBLIC_DEMO_EMAIL` and `EXPO_PUBLIC_DEMO_PASSWORD` as
environment secrets (see `environment-secrets` skill — never hardcode the password in
code or docs). Once both are set, `handleDemo` automatically switches to signing in as
that real account via Clerk instead of the local-only fallback, and `demo@foodloop.life`
+ the password stored in that secret becomes the credential pair to hand to Apple.
This path is optional and not required for submission — the credential-free path above
already satisfies Apple's review requirements today.

### 4g. IAP / Subscriptions

FoodLoop 1.0 has **no in-app purchases or subscriptions** — the Shop flow uses external
payment handling. If you add a subscription before submission:

- [ ] Declare the subscription in App Store Connect → In-App Purchases
- [ ] Add a restore-purchase button accessible without logging in
- [ ] Update the Privacy Label to include "Purchase History" under "Purchases" (already declared)

### 4h. Privacy Manifest (PrivacyInfo.xcprivacy)

Apple requires a Privacy Manifest (`PrivacyInfo.xcprivacy`) for all apps using
"Required Reason" APIs (UserDefaults, file timestamps, system boot time, disk space).

FoodLoop ships an **explicit, curated manifest** — do not rely on the auto-generated one:

- **Source file**: `templates/PrivacyInfo.xcprivacy`
- **Wired via**: `plugins/withPrivacyManifest.ts` (Expo Config Plugin, registered in `app.json`)
- **What it declares**: four Required Reason API categories + all nine collected data types
  (Health, Fitness, CoarseLocation, UserID, Email, Name, UsageData, CrashData, PurchaseHistory)

The plugin copies the manifest into `ios/<AppName>/PrivacyInfo.xcprivacy` during every
`expo prebuild` call (which EAS Build triggers automatically). No manual Xcode step needed.

Checklist:
- [x] `templates/PrivacyInfo.xcprivacy` exists with all required entries
- [x] `plugins/withPrivacyManifest` registered in `app.json` plugins array
- [ ] After a production EAS build: open the `.xcarchive` in Xcode Organizer → verify
  `PrivacyInfo.xcprivacy` appears under the app bundle (not just the Expo framework)
- [ ] All four `NSPrivacyAccessedAPITypeReasons` present: `CA92.1` (UserDefaults),
  `C617.1` (FileTimestamp), `35F9.1` (SystemBootTime), `E174.1` (DiskSpace)
- [ ] `NSPrivacyTracking` is `false`, `NSPrivacyTrackingDomains` is empty

### 4i. Export compliance (Encryption)

- [x] `"ITSAppUsesNonExemptEncryption": false` is already set in `app.json` → `ios.infoPlist` — re-verified present. Since FoodLoop only uses standard HTTPS/TLS (no custom crypto), this value is correct and pre-answers the Export Compliance dialog for programmatic uploads.
- [ ] Still double-check in App Store Connect → Version → Export Compliance that the answer shows **"Yes, exempt"** after the first upload (the `app.json` flag pre-fills this, but it's worth a manual glance before submitting).

### 4j. Final sanity check

- [x] Privacy Policy URL is live and readable by Apple reviewers (no auth wall): `https://foodloop.life/api/legal/privacy`
- [x] Terms of Service URL is live: `https://foodloop.life/api/legal/terms`
- [x] Support URL is live: `https://foodloop.life/api/legal/support`
- [ ] The app does not crash on first launch on a fresh simulator (no AsyncStorage state) — needs a real device/simulator run
- [ ] Onboarding flow completes without errors — needs a real device/simulator run
- [x] AI Coach falls back gracefully when network is unavailable (deterministic fallback confirmed in `lib/coach.ts` / `lib/coachStream.ts`)
- [x] No "TODO", "Lorem ipsum", or hardcoded test credentials found in a codebase-wide search of `app/`

**Newly-found gap, fixed during this audit:** `LEGAL_URLS` (`constants/legal.ts`) reads
`EXPO_PUBLIC_PRIVACY_URL` / `EXPO_PUBLIC_TERMS_URL` from `process.env` at build time, and
those were previously only set as Replit dev-environment secrets — pointing at the
Replit dev domain, not `foodloop.life`. Since real EAS cloud builds do **not** inherit
Replit's env vars (only what's declared in `eas.json` → `build.<profile>.env`), a real
App Store binary would have shipped with the legal links either broken (dev domain,
unreachable after the session ends) or empty (undefined → `""` → `WebBrowser.openBrowserAsync("")`
silently does nothing when tapped). Fixed by adding `EXPO_PUBLIC_PRIVACY_URL`,
`EXPO_PUBLIC_TERMS_URL`, and the new `EXPO_PUBLIC_SUPPORT_URL` to the `preview` and
`production` profiles in `eas.json`, pointing at the real `https://foodloop.life/api/legal/*`
routes. A "Support" row was also added to Profile → Rechtliches next to Datenschutz/Nutzungsbedingungen
so the support page is reachable in-app, not just from the App Store Connect metadata field.

---

## 5. Links & References

| Resource | URL |
|---|---|
| App Store Connect | <https://appstoreconnect.apple.com> |
| Apple Developer Portal | <https://developer.apple.com> |
| EAS Submit docs | <https://docs.expo.dev/submit/ios/> |
| EAS Credentials docs | <https://docs.expo.dev/app-signing/managed-workflow/> |
| Privacy Manifest requirement | <https://developer.apple.com/documentation/bundleresources/privacy_manifest_files> |
| App Privacy Details (Apple) | <https://developer.apple.com/app-store/app-privacy-details/> |
| HealthKit App Review guidelines | <https://developer.apple.com/app-store/review/guidelines/#health-and-health-research> |
| Fastlane Frameit (screenshot framing) | <https://docs.fastlane.tools/actions/frameit/> |
