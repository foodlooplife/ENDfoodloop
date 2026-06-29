# EAS Build & device testing — FoodLoop

This app builds native binaries with **EAS Build** so the native health sync
(Apple HealthKit / Android Health Connect) can be tested on a real device. The
build config (`eas.json`, `app.json`) and the CI pipeline
(`.github/workflows/eas-preview-build.yml`) are already in place.

The steps below require **external accounts that must be created by a human** —
they cannot be automated. Once they are done, every merge to `main` produces a
testable preview build automatically.

## What is already automated

- `eas.json` — `development` / `preview` / `production` profiles, with the right
  `bundleIdentifier` (`life.foodloop.app`) and `android.package`.
- `app.json` — HealthKit entitlement + Health Connect permissions + usage strings.
- GitHub Actions workflow that runs `eas build --profile preview --platform all`
  on every merge to `main` (path-filtered to the mobile app), plus a manual
  "Run workflow" trigger where you can choose the platform/profile.
- `pnpm` scripts in `package.json`: `eas:init`, `build:dev`, `build:preview`,
  `build:production`.

## One-time manual setup (requires accounts)

Run these from `artifacts/health-coach`.

### 1. Expo account + link the project

```bash
npm i -g eas-cli         # if not installed
eas login                # sign in to your Expo account
pnpm run eas:init        # creates the EAS project and writes extra.eas.projectId into app.json
```

`eas init` is what fills in the `extra.eas.projectId` (and `owner`) fields in
`app.json`. Until that is done, `eas build` has no project to build against.

### 2. CI token for GitHub Actions

1. Create an access token at <https://expo.dev/settings/access-tokens>.
2. In GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
3. Name it `EXPO_TOKEN`, paste the value.

The workflow fails fast with a clear error if this secret is missing.

### 3. iOS credentials (Apple Developer Program, paid)

```bash
eas credentials -p ios          # let EAS create/manage the distribution cert + provisioning profile
```

EAS can generate and store these for you after you sign in with an Apple
Developer account. For internal device installs, register the test devices:

```bash
eas device:create               # register a device UDID for ad-hoc/internal distribution
```

Fill in the `submit.production.ios` placeholders in `eas.json`
(`appleId`, `ascAppId`, `appleTeamId`) only when you are ready to submit to the
App Store.

### 4. Android credentials (Google Play, paid — optional, iOS-first)

```bash
eas credentials -p android      # EAS generates/stores the upload keystore
```

For Play submission, add a Play service-account JSON at
`./google-service-account.json` (referenced by `eas.json`).

## Build & install on a device

```bash
pnpm run build:dev        # development client (needs `expo-dev-client`) for live native debugging
pnpm run build:preview    # standalone internal build (iOS .ipa / Android .apk)
```

EAS returns a QR code / install URL. Open it on the device to install. iOS
devices must be registered (step 3) for internal distribution to install.

## Notes

- Builds run on EAS cloud builders, so CI only needs `EXPO_TOKEN` — no macOS
  runner or Xcode is required in GitHub Actions.
- `appVersionSource` is `local`, so `ios.buildNumber` / `android.versionCode`
  in `app.json` drive the build numbers — bump them per release.
- The preview/development profiles point `EXPO_PUBLIC_API_URL` at the production
  API (`https://foodloop.life/api`); change it in `eas.json` if you want device
  builds to hit a different backend.

## Database migrations in production

Schema migrations run **automatically on every server startup** via
`runAppMigrations()` in `artifacts/api-server/src/index.ts`. No manual SQL
step is required after deploying.

### How it works

- `lib/db/src/runMigrations.ts` contains every migration as inline idempotent
  SQL (all statements use `CREATE … IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`).
- A lightweight `_migrations` tracking table is created on first boot; already-
  applied migrations are skipped on subsequent starts.
- Failures are **non-fatal** — the server logs an error and starts anyway,
  because the production database likely already has the schema in place from a
  prior deploy.

### Adding a new migration

1. Write the new SQL using `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` guards.
2. Append a new entry to the `MIGRATIONS` array in
   `lib/db/src/runMigrations.ts` with a unique `id` (e.g. `0013_my_feature`).
3. Add the corresponding file under `lib/db/migrations/` for reference.
4. The next deploy will pick it up and apply it automatically.

### Development database

The dev database is kept in sync by `scripts/post-merge.sh`, which runs
`pnpm --filter db push-force` (drizzle-kit push) after every task merge.
The startup migration runner also executes in dev, but since push-force
already applied the changes it will simply skip all entries.
