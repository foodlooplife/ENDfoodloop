# EAS Build, TestFlight & App Store — FoodLoop

This document covers the full lifecycle: **local dev → preview build → TestFlight → App Store submission**.

For Privacy Labels, Store Metadata, Screenshot Plan and the Pre-Submission Checklist see
**[APP_STORE_LAUNCH.md](./APP_STORE_LAUNCH.md)**.

---

## What is already automated

- `eas.json` — `development` / `preview` / `production` build profiles, with the right
  `bundleIdentifier` (`life.foodloop.app`), `android.package`, and the iOS submit block.
- `app.json` — HealthKit entitlement, Health Connect permissions, usage strings, encryption
  exemption (`ITSAppUsesNonExemptEncryption: false`).
- GitHub Actions workflow (`.github/workflows/eas-preview-build.yml`) — builds a preview
  on every merge to `main`; manual trigger lets you choose platform/profile.
- `pnpm` scripts: `eas:init`, `build:dev`, `build:preview`, `build:production`.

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

## Siri Shortcuts & App Intents

FoodLoop supports four Siri shortcuts: **Score abfragen**, **Atemübung starten**,
**Check-in starten**, and **Mahlzeit loggen**.  These are wired up via the
`plugins/withSiriShortcuts` Expo config plugin which runs during every EAS build.

### What the plugin does

1. **`Info.plist`** — adds `NSUserActivityTypes` with the four activity type
   identifiers (`life.foodloop.app.intent.*`).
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

- [ ] `buildNumber` bumped in `app.json`
- [ ] `eas submit` credentials filled in `eas.json` (or passed via env vars)
- [ ] Privacy Policy URL live: `https://foodloop.life/api/legal/privacy`
- [ ] Account deletion path tested (Profile → Privacy Center → Konto löschen)
- [ ] Demo account credentials stable and entered in App Review Information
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
