# EAS Build, TestFlight & App Store — FoodLoop

This document covers the full lifecycle: **local dev → preview build → TestFlight → App Store submission**.

For Privacy Labels, Store Metadata, Screenshot Plan and the Pre-Submission Checklist see
**[APP_STORE_LAUNCH.md](./APP_STORE_LAUNCH.md)**.

---

## What is already automated

- `eas.json` — `development` / `preview` / `production` build profiles, with the right
  `bundleIdentifier` (`com.foodloop.life`), `android.package`, and the iOS submit block.
- `app.json` — HealthKit entitlement, Health Connect permissions, usage strings, encryption
  exemption (`ITSAppUsesNonExemptEncryption: false`).
- GitHub Actions workflow (`.github/workflows/eas-preview-build.yml`) — full pipeline on
  every merge to `main` and on manual trigger:
  1. **Native import guard** — rejects forbidden/missing native modules before EAS.
  2. **TypeScript check** — full workspace typecheck.
  3. **`expo-doctor`** — validates `app.json` plugins, SDK compatibility, and native config;
     aborts the workflow (before spending any EAS build minutes) if it exits non-zero.
  4. **EAS build** (`--wait --json`) — waits for the remote build to finish and captures
     machine-readable JSON so the install URL is available immediately.
  5. **GitHub PR comment** — posts a table with install links when the workflow runs in a PR.
  6. **Tester email** — sends the install URL to every address in `TESTER_EMAILS` via Resend.
- `pnpm` scripts: `eas:init`, `build:dev`, `build:preview`, `build:production`.
- `scripts/notify-testers.mjs` — standalone Node.js notifier (no extra deps); reads the EAS
  build JSON and sends a Resend email; used by the CI step and runnable locally.

---

## CI secrets to configure

| Secret | Required | Purpose |
|---|---|---|
| `EXPO_TOKEN` | **Yes** | Authenticates EAS CLI; create at <https://expo.dev/settings/access-tokens> |
| `RESEND_API_KEY` | Optional | Enables email notification; if absent, the email step is silently skipped |
| `TESTER_EMAILS` | Optional | Comma-separated recipient list, e.g. `alice@example.com,bob@example.com` |

All three go under **GitHub → Settings → Secrets and variables → Actions**.

The `RESEND_API_KEY` must belong to an account that has `foodloop.life` as a verified
sending domain (the domain is already configured in the Resend account).

---

## One-time manual setup (requires accounts)

Run all `eas` commands from `artifacts/health-coach`.

### 1. Expo account + link the project

```bash
npm i -g eas-cli         # install EAS CLI globally if not present
eas login                # sign in to your Expo account
pnpm run eas:init        # links the Replit project to EAS; writes extra.eas.projectId into app.json
```

`eas init` fills in `extra.eas.projectId` (and `owner`) in `app.json`. Until this is done,
`eas build` has no project to upload against.

### 2. CI token for GitHub Actions

1. Create a token at <https://expo.dev/settings/access-tokens>.
2. GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
3. Name it `EXPO_TOKEN`, paste the value.

The workflow fails fast with a clear error if the secret is missing.

### 3. iOS credentials (Apple Developer Program, paid)

```bash
eas credentials -p ios          # EAS creates/manages the distribution cert + provisioning profile
```

To install on real test devices before TestFlight:

```bash
eas device:create               # register a device UDID for ad-hoc / internal distribution
eas build -p ios --profile preview  # builds a signed .ipa for those devices
```

### 4. Android credentials (optional, iOS-first)

```bash
eas credentials -p android      # EAS generates/stores the upload keystore
```

Add a Play service-account JSON at `./google-service-account.json` (referenced by `eas.json`)
when you are ready for Google Play.

---

## Build & install on a device

```bash
pnpm run build:dev        # dev client (expo-dev-client) for live native debugging
pnpm run build:preview    # standalone .ipa/.apk for ad-hoc device testing
```

EAS prints a QR code / install URL. iOS devices must be registered (step 3) for ad-hoc
distribution to work.

---

## ARKit Face Scan — Digitaler Zwilling

FoodLoop kann das echte Gesicht des Nutzers per ARKit TrueDepth-Kamera einscannen und als
transluzentes Hologramm-Mesh auf den Digitalen Zwilling setzen.

### Voraussetzungen

| Anforderung | Details |
|---|---|
| iPhone mit TrueDepth | Face ID-fähige iPhones (X und neuer) |
| iOS 14+ | ARFaceTrackingConfiguration |
| Nativer EAS-Build | **Nicht** verfügbar in Expo Go oder Web-Preview |

### Wie es funktioniert

```
Digital Twin Tab (twin.tsx)
  ├── "Gesicht hinzufügen"-Chip (unter dem 3D-Body)
  │     → checkFaceScanSupport() via ARFaceScanModule
  │     → Expo Go / kein TrueDepth → Alert (kein Crash)
  │     → nativer Build + TrueDepth → /face-scan Modal
  │
  └── face-scan.tsx (Modal)
        ├── startScan() — öffnet ARSession (ARFaceTrackingConfiguration)
        ├── onFaceMesh events — empfängt { vertices, indices, uvs } pro Frame
        ├── Capture-Button → AsyncStorage["fl_face_mesh_v1"] = JSON.stringify(mesh)
        └── router.back() → Twin-Tab lädt Mesh neu bei nächstem GL-Context

DigitalTwinBody3D.tsx
  └── onContextCreate
        ├── Promise.all([loadGltf(), loadStoredFaceMesh()])
        ├── buildFaceGeometry(mesh, bodyBB)
        │     ├── skaliert ARKit-Metrik-Koordinaten auf Body-Einheiten
        │     ├── flipt Z (Nase zeigt nach vorne)
        │     └── positioniert am Kopf-Anker (~88 % der Body-Höhe)
        └── THREE.Mesh(faceGeo, shell) — selber Hologramm-Shader wie der Body
```

### Quelldateien

| Datei | Zweck |
|-------|-------|
| `modules/ARFaceScan/index.ts` | JS-API (`checkFaceScanSupport`, `startFaceScan`, `stopFaceScan`, `subscribeFaceMesh`) |
| `modules/ARFaceScan/ios/ARFaceScanModule.swift` | Nativer ARKit-Session-Controller, emittiert `onFaceMesh` |
| `modules/ARFaceScan/ios/ARFaceScanModule.m` | ObjC-Bridge (RCT_EXTERN_MODULE) |
| `plugins/withARKitFaceScan.ts` | Config-Plugin: Info.plist, Xcode-Target, ARKit.framework |
| `app/face-scan.tsx` | Scan-Screen (Modal-Route `/face-scan`) |
| `components/DigitalTwinBody3D.tsx` | Lädt + rendert das Mesh als Hologramm-Teil |

### Datenpersistenz

Das Mesh wird lokal in `AsyncStorage["fl_face_mesh_v1"]` als JSON gespeichert.
Kein Server-Upload. Zurücksetzen via „Gesichtsscan zurücksetzen"-Chip im Twin-Tab.

---

## Siri Shortcuts & App Intents

FoodLoop supports four Siri shortcuts: **Score abfragen**, **Atemübung starten**,
**Check-in starten**, and **Mahlzeit loggen**.  These are wired up via the
`plugins/withSiriShortcuts` Expo config plugin which runs during every EAS build.

### What the plugin does

1. **`Info.plist`** — adds `NSUserActivityTypes` with the four activity type
   identifiers (`com.foodloop.life.intent.*`).
2. **Entitlements** — adds `com.apple.developer.siri = true`.
3. **Swift helper** (`FoodLoopSiriModule.swift` + Objective-C bridge) — a
   lightweight React Native native module that donates `NSUserActivity` objects
   from JavaScript so iOS surfaces proactive shortcut suggestions on the lock
   screen and in Spotlight.

### Important: native build required

These features are **not available in Expo Go or the web preview**.  They only
activate in a real iOS binary built with EAS:

```bash
pnpm run build:dev        # development client — full Siri support on device
pnpm run build:preview    # standalone internal build
```

No additional Apple Developer entitlements are required beyond what is already
in place for HealthKit (the Siri entitlement is automatically provisioned by
EAS Credentials once you have added `"com.apple.developer.siri": true` to the
entitlements, which the plugin does automatically).

### How donation works

Every time a user opens the Score Detail, Breathwork, or Check-in screen, the
app calls `donateSiriActivity()` from `lib/siriIntents.ts`.  This tells iOS
that the user performed this action, and iOS learns to suggest the corresponding
shortcut at the right time of day.  Donations are a no-op in Expo Go.

### Adding a shortcut to Siri manually

Users can also find and add shortcuts via **Profile → Siri & Sprachbefehle**
inside the app, which walks them through the iOS Shortcuts app step by step.

---

## Notes

## TestFlight upload (production build → internal testers)

### Step 1 — Fill in the submit credentials in `eas.json`

Open `eas.json` and replace the three placeholder values in `submit.production.ios`:

| Placeholder | Where to find it |
|---|---|
| `REPLACE_WITH_APPLE_ID_EMAIL` | The Apple ID e-mail you use to sign in to App Store Connect |
| `REPLACE_WITH_APP_STORE_CONNECT_APP_ID` | App Store Connect → App Information → General → **Apple ID** (a plain number, e.g. `1234567890`) |
| `REPLACE_WITH_APPLE_TEAM_ID` | <https://developer.apple.com/account> → Membership details → **Team ID** (10 chars, e.g. `ABCD123456`) |

These values stay in `eas.json` **only after** you are ready to submit — do not commit real
credentials; keep them local or use EAS environment variables.

### Step 2 — Bump the build number

Every binary uploaded to App Store Connect must have a unique `buildNumber`. Edit `app.json`:

```json
"ios": {
  "buildNumber": "2"   // increment by 1 for each upload
}
```

### Step 3 — Build the production binary

```bash
eas build -p ios --profile production
```

EAS builds on a cloud macOS runner. The command exits once the build is queued; monitor
progress at <https://expo.dev> or add `--wait` to block until it finishes.

### Step 4 — Submit to TestFlight

```bash
eas submit -p ios --profile production
```

EAS picks up the latest successful production build and uploads it to App Store Connect via
the Apple Transporter API. After a few minutes the build appears in App Store Connect →
TestFlight with status **"Processing"**, then **"Ready to submit"**.

### Step 5 — Add internal testers

App Store Connect → TestFlight → **Internal Testing** → Add testers (must be App Store
Connect users on your team, no review required). They receive an e-mail with a TestFlight
install link.

### Step 6 — External TestFlight (optional, up to 10,000 testers)

App Store Connect → TestFlight → **External Groups → Add Group**.
External builds require a brief Beta App Review (~24 h) before testers can install.
Provide the same Demo account details you will use for App Review (see APP_STORE_LAUNCH.md §4f).

---

## App Store submission (full review)

### Step 1 — Prepare the version in App Store Connect

1. App Store Connect → **My Apps → FoodLoop → + Version or Platform → iOS**.
2. Fill metadata using the drafts in **APP_STORE_LAUNCH.md §2** (Name, Subtitle, Description,
   Keywords, URLs, Age Rating, Copyright).
3. Upload screenshots for iPhone 6.9″ and 5.5″ per the plan in **APP_STORE_LAUNCH.md §3**.
4. Add App Privacy answers per the matrix in **APP_STORE_LAUNCH.md §1**.

### Step 2 — Select the build

On the version page, click **+ Build** and select the production build uploaded in the
TestFlight step above (it must show "Ready to submit").

### Step 3 — Fill App Review Information

- **Demo account**: `demo@foodloop.life` / _(stable password)_
- **Review notes**: copy the text from APP_STORE_LAUNCH.md §4f.
- **Attachment**: optional — a short screen-recording (.mov) of the onboarding flow helps reviewers.

### Step 4 — Export Compliance

Select **"Yes, our app uses encryption"** → **"Yes, exempt"** (standard HTTPS/TLS).
`ITSAppUsesNonExemptEncryption: false` in `app.json` pre-answers this automatically for
programmatic uploads — confirm the value is present before submitting.

### Step 5 — Submit for Review

Click **"Submit for Review"**. Apple's standard review SLA is 24–48 hours. Watch for
e-mail notifications or check App Store Connect → Activity.

---

## Release notes checklist before each submission

Run through **APP_STORE_LAUNCH.md §4** before every submit. Quick summary:

- [x] `buildNumber` bumped in `app.json` (currently `"3"`; bump again by 1 for the next upload)
- [x] `eas submit` credentials filled in `eas.json`
- [x] Privacy Policy URL live: `https://foodloop.life/api/legal/privacy`
- [x] Support URL live: `https://foodloop.life/api/legal/support`
- [ ] Account deletion path tested (Profile → Privacy Center → Konto löschen)
- [x] Demo account: no credentials needed — "Demo-Konto ansehen" on the login screen works with zero setup (see APP_STORE_LAUNCH.md §4f)
- [ ] No placeholder text in screenshots or live app

---

## General notes

- Builds run on EAS cloud builders — no macOS runner or Xcode needed in CI.
- `appVersionSource` is `local`, so `ios.buildNumber` / `android.versionCode` in `app.json`
  drive build numbers — bump them manually per release.
- Preview/development profiles set `EXPO_PUBLIC_API_URL` to `https://foodloop.life/api`;
  change it in `eas.json` if you want device builds pointing at a different backend.
- If reviewers reject for HealthKit without explicit use: cite the `NSHealthShareUsageDescription`
  in `app.json` and the justification text in APP_STORE_LAUNCH.md §1d.

---

---

## iOS Widgets & Apple Watch

FoodLoop ships a native **WidgetKit extension** (Home Screen + Lock Screen) and a
**watchOS App with complications** (score on the watch face). Both require a
**native EAS build** — they do **not** work in Expo Go, the web preview, or
`expo start`. They cannot be tested in a simulator without an Apple Developer
account and a locally-generated provisioning profile.

### How it works

```
FoodLoopContext (score changes)
  │
  └──▶ buildWidgetSnapshot(score)   [lib/widgetSnapshot.ts]
         │  (score, category, limitingPillar, bestAction, date, updatedAt)
         │
         └──▶ writeWidgetSnapshot(snap)  [modules/WidgetBridge/index.ts]
                │  (no-op on Android/web/Expo Go)
                │
                └──▶ WidgetBridgeModule.swift (native iOS)
                       ├── UserDefaults(suiteName: "group.com.foodloop.life")
                       │     writes JSON snapshot
                       └── WidgetCenter.shared.reloadAllTimelines()
                             triggers immediate widget refresh

WidgetKit Extension (targets/FoodLoopWidget/)
  └── reads UserDefaults("group.com.foodloop.life") every 30 min or on reload
      shows: small/medium Home Screen widgets + Lock Screen variants

watchOS App (targets/FoodLoopWatch/)
  └── reads same UserDefaults, shows score + limiting pillar + best action
      ComplicationController → all watch face families (modular, graphic, etc.)
```

All source files:

| File | Purpose |
|------|---------|
| `lib/widgetSnapshot.ts` | Snapshot type + `buildWidgetSnapshot(score)` |
| `modules/WidgetBridge/index.ts` | JS API (`writeWidgetSnapshot`, `readWidgetSnapshot`) |
| `modules/WidgetBridge/ios/WidgetBridgeModule.swift` | Native module (UserDefaults + WidgetCenter) |
| `targets/FoodLoopWidget/FoodLoopWidget.swift` | WidgetKit views (small, medium, lock screen variants) |
| `targets/FoodLoopWidget/FoodLoopWidgetBundle.swift` | Widget entry point (`@main`) |
| `targets/FoodLoopWatch/FoodLoopWatchApp.swift` | watchOS app entry point |
| `targets/FoodLoopWatch/ContentView.swift` | Watch main view (score + pillar + action) |
| `targets/FoodLoopWatch/ComplicationController.swift` | All CLKComplicationFamily variants |
| `plugins/withFoodLoopWidgets.ts` | Master Expo Config Plugin (orchestrates all sub-plugins) |
| `plugins/withAppGroup.ts` | Adds `group.com.foodloop.life` entitlement to main app |
| `plugins/withWidgetExtension.ts` | Adds WidgetKit Xcode target |
| `plugins/withWatchExtension.ts` | Adds watchOS Xcode target |
| `plugins/withWidgetBridgeModule.ts` | Adds WidgetBridgeModule.swift to main app target |

### Apple Developer prerequisites

Before the widget and Watch extensions can be code-signed and installed, you need:

1. **App Group registered** in Apple Developer Portal:
   - Log in at <https://developer.apple.com/> → Identifiers → App Groups
   - Create `group.com.foodloop.life` if it does not exist
   - Enable it on the main app identifier (`com.foodloop.life`), the widget identifier
     (`com.foodloop.life.widget`), and the Watch app identifier
     (`com.foodloop.life.watchkitapp`)

2. **Provisioning profiles** — EAS regenerates them automatically on build if you
   use managed credentials (`eas credentials -p ios`). Make sure the App Group
   capability is included.

3. **Watch pairing** — the watchOS app only appears on a paired Apple Watch. For
   simulator testing, pair a watchOS simulator to an iOS simulator in Xcode.

### Build commands

```bash
# From artifacts/health-coach:

# Dev build (includes native debugger, use on a registered test device)
pnpm run build:dev

# Preview / internal distribution build (ships to TestFlight or ad-hoc devices)
pnpm run build:preview

# Production build (App Store submission)
pnpm run build:production
```

`expo prebuild` (which EAS runs automatically) triggers all Config Plugins, which:
- Add the App Group entitlement to the main app target
- Copy Swift sources from `targets/` and `modules/WidgetBridge/ios/` into the
  generated `ios/` directory
- Add the `FoodLoopWidget` and `FoodLoopWatch` Xcode targets with correct
  build settings, frameworks, and entitlements

No manual Xcode project editing is required.

### Widget sizes shipped

| Family | Where |
|--------|-------|
| `systemSmall` | Home Screen 2×2 — Score + Category |
| `systemMedium` | Home Screen 4×2 — Score + Pillar + Best Action |
| `accessoryCircular` | Lock Screen circular — Score |
| `accessoryRectangular` | Lock Screen rectangular — Score + Category |
| `accessoryInline` | Lock Screen inline — Score label |

### Watch complications shipped

All `CLKComplicationFamily` variants are handled:
`modularSmall`, `modularLarge`, `utilitarianSmall`, `utilitarianLarge`,
`circularSmall`, `extraLarge`, `graphicCorner`, `graphicCircular`,
`graphicBezel`, `graphicRectangular`, `graphicExtraLarge`.

### Refresh cadence

- **Immediate** — after every check-in or food log, `WidgetCenter.reloadAllTimelines()`
  is called from the app, so widgets update within seconds.
- **Background** — WidgetKit requests a new timeline every 30 minutes as a safety net.

### Deep links from widgets

Tapping any widget opens the app at `foodloop://score-detail` (Score-Detail screen).
The `scheme: "foodloop"` is already configured in `app.json`.

### Troubleshooting — widget shows a stale score mid-day

The snapshot is written on **every** score recompute. The trigger is a single
effect in `context/FoodLoopContext.tsx` keyed on the memoised `score` object:
because `score` is derived from all inputs, any check-in, food log, workout,
protocol completion, Watch sync, or autopilot confirm that moves the score also
re-runs the effect and calls `writeWidgetSnapshot(buildWidgetSnapshot(score))`.
So if the *in-app* score changed but the widget did not, the break is on the
native write/reload path, not in JS. Check, in order:

1. **Is the native module even compiled?** `writeWidgetSnapshot` is a silent
   no-op unless `NativeModules.WidgetBridgeModule` exists. That requires
   `modules/WidgetBridge/ios/WidgetBridgeModule.swift` **and** `.m` to be present
   *before* prebuild — `plugins/withWidgetBridgeModule.ts` only `console.warn`s if
   a source file is missing, so a missing file is invisible until you read the
   prebuild log. Confirm both files exist and the prebuild log has no
   `[withWidgetBridgeModule] Source not found`.
2. **Is `withFoodLoopWidgets` in `app.json` → `expo.plugins`?** If it is missing,
   the whole native chain (App Group, widget, Watch, bridge) is never applied.
3. **App Group entitlement present on the main app target?** Without it
   `UserDefaults(suiteName:)` returns `nil`. The native module now logs
   `App Group … unavailable` via `os_log` (subsystem `com.foodloop.life`,
   category `WidgetBridge`) and rejects the JS promise — visible in **Console.app
   / device logs even in Release builds**. Open Console.app, filter on
   `WidgetBridge`, and trigger a check-in.
4. **Widget extension reading the same suite + key?** `targets/FoodLoopWidget`
   must read `UserDefaults(suiteName: "group.com.foodloop.life")` /
   `foodloop_widget_snapshot` — the exact pair the bridge writes.

The native `writeSnapshot` no longer swallows errors: App Group failure and JSON
encoding failure both `os_log(.error)` and reject the promise. A successful write
always calls `WidgetCenter.shared.reloadAllTimelines()` for an immediate refresh.

## Database migrations in production

Schema migrations run **automatically on every server startup** via
`runAppMigrations()` in `artifacts/api-server/src/index.ts`. No manual SQL step required.

### How it works

- `lib/db/src/runMigrations.ts` — every migration as inline idempotent SQL
  (`CREATE … IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`).
- A `_migrations` tracking table is created on first boot; already-applied migrations skip.
- Failures are **non-fatal** — server logs an error and starts anyway.

### Adding a new migration

1. Write SQL using `IF NOT EXISTS` guards.
2. Append to `MIGRATIONS` in `lib/db/src/runMigrations.ts` with a unique `id`.
3. Add the corresponding file under `lib/db/migrations/` for reference.
4. Next deploy picks it up automatically.

### Development database

`scripts/post-merge.sh` runs `pnpm --filter db push-force` after every task merge.
The startup runner also runs in dev but skips already-applied entries.

---

## Stripe webhook smoke-test (#187)

After each deployment, verify the Stripe webhook endpoint is reachable and returns a
sensible response. The automated test suite (`stripe-webhook-smoke.test.ts`) covers this
in CI. For a live smoke-test against a deployed environment:

### Automated (CI/validation step)

```bash
pnpm --filter @workspace/api-server run test
```

The vitest run includes `src/routes/__tests__/stripe-webhook-smoke.test.ts`, which verifies:
- `POST /api/stripe/webhook` without a signature header → 400 (not 500).
- `POST /api/stripe/webhook` with an invalid signature → 400 (not 500).
- `POST /api/stripe/webhook` with a valid payload → 200 `{ received: true }`.
- The raw `Buffer` body is passed to `processWebhook` (not a parsed object).

The same test suite is registered as the `billing-tests` validation step.

### Manual post-deployment check (using Stripe CLI)

Requires the [Stripe CLI](https://stripe.com/docs/stripe-cli) installed and authenticated.

```bash
# 1. Find the deployed webhook URL
WEBHOOK_URL="https://$REPLIT_DOMAINS/api/stripe/webhook"

# 2. Trigger a test event via the Stripe CLI
stripe trigger invoice.payment_failed --webhook-endpoint "$WEBHOOK_URL"

# 3. Expected response: HTTP 400 (missing Stripe-Signature — that's correct for CLI
#    events without the shared secret; the endpoint is reachable and routing correctly)
```

To run a fully verified end-to-end test with a real signature:

```bash
# Listen for webhooks and forward to the deployed URL (requires the webhook secret)
stripe listen --forward-to "$WEBHOOK_URL"
# In another terminal:
stripe trigger invoice.payment_failed
```

A 200 `{ received: true }` response confirms the endpoint is reachable, positioned
correctly in the Express middleware chain (before `express.json()`), and processing
webhook events normally.
