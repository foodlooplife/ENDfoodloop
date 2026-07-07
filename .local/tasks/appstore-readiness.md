# App Store & TestFlight Readiness

## What & Why
Vor dem öffentlichen Launch braucht die App vollständige Store-Metadaten, einen funktionierenden TestFlight-Build und eine interne Beta-Phase. Ohne diese Vorbereitung kann Apple den Review ablehnen oder der Launch verzögert sich.

## Done looks like
- EAS Preview Build läuft sauber durch (`eas build --profile preview`)
- App landet in TestFlight und ist auf physischen iOS-Geräten installierbar
- `app.json` enthält korrekte `version`, `buildNumber`, App-Namen ("FoodLoop"), Bundle-ID, und alle iOS `infoPlist` Usage-Strings (Location, Camera, Microphone, HealthKit)
- App Store Connect: deutsche App-Beschreibung (kurz + lang), 6 Screenshots (iPhone 6.7"), Datenschutz-URL, Support-URL ausgefüllt
- Privacy Manifest (`PrivacyInfo.xcprivacy`) vorhanden mit allen genutzten APIs deklariert (Location, Camera, Microphone, UserDefaults)
- Keine Crasher in den ersten 15 Minuten Standardnutzung (Onboarding → Today → Pillar → Coach → Shop)

## Out of scope
- Android / Google Play (zweiter Schritt)
- Lokalisierung in weitere Sprachen

## Steps
1. **`app.json` & `eas.json` finalisieren** — `version` auf `1.0.0`, `buildNumber` auf `1`; alle iOS `infoPlist` Usage-Strings für Location, Camera, Microphone, HealthKit eintragen; `appVersionSource: "local"` bestätigen.
2. **Privacy Manifest anlegen** — `artifacts/health-coach/ios/PrivacyInfo.xcprivacy` mit den genutzten Required Reason APIs (NSUserDefaults, File timestamp, System boot time) + Datenschutzfähigkeiten (Location, Camera, Microphone).
3. **EAS Preview Build triggern** — `pnpm --filter @workspace/health-coach run build:preview`; Build-Log auf Fehler prüfen; IPA in TestFlight hochladen.
4. **App Store Connect befüllen** — Deutsche Kurzbeschreibung (30 Zeichen), Langbeschreibung, Datenschutz-URL (z.B. `/privacy`), Support-URL, Promotion-Text.
5. **Screenshots erstellen** — 6 iPhone-6.7"-Screenshots (Today, Coach, Pillar, Shop, Connect, Score-Detail) via EAS Device Build oder Simulator; monochrom, kein Statusbar-Clutter.
6. **Interne Beta 1 Woche** — Mindestens 3 Tester auf physischen Geräten; Crasher und UX-Brüche sammeln; kritische Fixes vor Einreichung.

## Relevant files
- `artifacts/health-coach/app.json`
- `artifacts/health-coach/eas.json`
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/app.config.ts` (falls vorhanden)
