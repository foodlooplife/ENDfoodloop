---
name: Expo App Store config & permissions
description: How FoodLoop's Expo app.json/eas.json must be set up to be App-Store-submittable (usage strings, versioning, unused native modules).
---

# Expo App Store config & permissions (FoodLoop health-coach)

**Expo autolinks every installed `expo-*` / native module regardless of JS imports.**
So an installed-but-unused module (e.g. `expo-image-picker`) still ships its
permission-requiring framework into the binary and can trigger an App Store
rejection / latent crash for a missing usage string. For the permission audit,
*remove unused native deps* rather than adding a usage string you don't need.
**How to apply:** grep for imports of each `expo-*` native dep before a submission
audit; if zero imports, drop the dependency and `pnpm install`.

**iOS usage strings for `expo-location` and `expo-av` must be added manually to
`ios.infoPlist`** (`NSLocationWhenInUseUsageDescription`, `NSMicrophoneUsageDescription`)
because their config plugins are NOT listed in `app.json` `plugins`. expo-camera
IS in `plugins` so its `cameraPermission` is set there. Mic is genuinely used by
the Coach voice-capture (`expo-av` Audio recording in `useVoiceRecorder`).
Android location/RECORD_AUDIO are merged automatically from the libraries' own
AndroidManifests — no usage string needed on Android, and `android.permissions`
only ADDS to (never strips) library-merged permissions.

**Versioning:** `eas.json` `cli.appVersionSource: "local"` ⇒ the build number /
version code come from `app.json`: `ios.buildNumber` (string) + `android.versionCode`
(int), both decoupled from the user-facing `version` ("1.0.0").

**`eas.json` supports JSON5 comments** (`//`). eas-cli parses it with json5, so
inline documentation of submit placeholders is safe. Verify with the json5 dep if
unsure. `expo config --type public` prints a JS-object (single quotes), not strict
JSON — don't pipe it to a strict JSON parser; a clean exit means the config is valid.
