# Build & TestFlight CI: Kompilier-Check & automatischer Tester-Link

## What & Why
Die CI-Pipeline löst EAS-Preview-Builds aus, aber zwei Gaps kosten Zeit und manuelle Schritte: TypeScript-Check fängt keine Metro-Bundle- oder Native-Config-Fehler (z.B. kaputte `app.json`-Plugins), und nach einem erfolgreichen Build müssen Tester den Install-Link manuell im Expo-Dashboard suchen.

## Done looks like
- **Native Compile-Check vor EAS (#267):** die CI-Workflow-Datei führt `expo-doctor` und eine Metro-Bundle-Validierung (`expo export --platform ios --dev false` im Check-Modus oder `npx expo-doctor`) vor dem EAS-Build-Trigger aus; ein fehlgeschlagener Native-Config-Check bricht den Workflow ab, bevor Build-Minuten verbraucht werden.
- **Automatischer Tester-Link (#266):** nach einem erfolgreichen EAS-Preview-Build postet der CI-Workflow den QR-/Install-Link automatisch (z.B. als GitHub-PR-Comment, Slack-Nachricht oder Resend-E-Mail an die Tester-Liste); kein manueller Schritt im Expo-Dashboard mehr nötig.
- Bestehende CI-Schritte (Typecheck, Lint) werden nicht verändert.

## Out of scope
- App Store / Production-Releases (nur Preview/TestFlight).
- Neue Test-Suiten in CI (separater Task).

## Steps
1. **expo-doctor / Metro-Check (#267)** — CI-Step vor dem EAS-Build ergänzen: `expo-doctor` ausführen und bei Exit-Code ≠ 0 den Workflow abbrechen; alternativ `expo export --platform ios` im dry-run als Bundle-Validation.
2. **Post-Build Link-Notification (#266)** — EAS-Build-Webhook oder GitHub-Actions-Step nach abgeschlossenem Build: Install-Link per Resend-E-Mail an Tester-Gruppe versenden (nutzt bestehende Resend-Integration) und/oder als PR-Comment posten.

## Relevant files
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/app.json`
- `artifacts/health-coach/eas.json`
