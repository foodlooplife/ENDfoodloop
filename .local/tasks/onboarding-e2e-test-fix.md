# Onboarding End-to-End Test & Bugfix

## What & Why
Der 13-Schritte-Onboarding-Flow (Willkommen → Basisdaten → Ziele → Plan → Körper → Aktivität → Ernährung → Training → Schlaf → Mind → Tagesrhythmus → Datenquellen → Datenschutz) wurde nie vollständig end-to-end durchgetestet. Es ist unklar, ob der Flow für neue Nutzer wirklich fehlerfrei durchläuft (inkl. Demo-Modus, Consent-Screen, Persistenz und Übergabe an die App). Dieser Task verifiziert den kompletten Prozess praktisch und behebt gefundene Bugs.

## Done looks like
- Ein neuer Nutzer kann sich per Clerk registrieren/anmelden und alle 13 Onboarding-Schritte ohne Abstürze, Sackgassen oder fehlende Validierung durchlaufen.
- Der „30-Tage-Demo"-Bypass funktioniert weiterhin fehlerfrei und landet korrekt im Today-Tab mit Annas Demo-Daten.
- Nach Abschluss des regulären Flows ist `onboarded = true`, das erfasste Profil ist in AsyncStorage persistiert und übersteht einen App-Neustart.
- Consent-Schritt (Datenschutz) speichert die Auswahl korrekt und wirkt sich sofort auf `ConsentGate`-geschützte Features aus (z. B. AI Coach, Digital Twin).
- Plan-Auswahl (Free/Athlete/Longevity) verhält sich konsistent und nachvollziehbar für den Nutzer (kein stiller Fallback ohne Erklärung).
- Intro-Video/Audio-Assets laden zuverlässig oder degradieren sauber ohne Crash, falls sie fehlen.
- Zurück-Navigation zwischen Schritten verliert keine bereits eingegebenen Daten.
- Alle während des Tests gefundenen Bugs sind behoben; `pnpm run typecheck` ist grün und der Expo-Bundle startet sauber.

## Out of scope
- Neugestaltung des Onboarding-Designs oder zusätzliche neue Schritte/Felder.
- Änderungen an der Score-Engine oder den Pillar-Engines.
- Echter Stripe-Checkout-Flow (bleibt wie vorhanden hinter der Test-Phase-Logik).
- Server-seitige Sync-/Migrationslogik jenseits dessen, was für einen funktionierenden Onboarding-Abschluss nötig ist.

## Steps
1. **Flow-Audit** — Systematisch jeden der 13 Schritte plus Intro/Demo-Bypass durchgehen (Rendering, Validierung, Weiter/Zurück-Navigation, Datenerhalt bei Zurück-Navigation, Skip-Logik bei optionalen Feldern).
2. **Persistenz- & Gate-Verifikation** — Prüfen, dass `completeOnboarding` den Zustand korrekt in AsyncStorage schreibt, `onboarded` das Tab-Gating (`(tabs)/_layout.tsx`) korrekt steuert, und ein App-Neustart nach Onboarding-Abschluss nicht erneut ins Onboarding zurückführt.
3. **Consent- & Plan-Schritt** — Verifizieren, dass der Datenschutz-Schritt echte Consent-Blocks setzt und `ConsentGate`-Features danach richtig reagieren; klären/fixen, wie die Plan-Auswahl kommuniziert und verarbeitet wird.
4. **Asset- & Fehlerfall-Härtung** — Sicherstellen, dass fehlende oder langsam ladende Video-/Audio-Assets nicht zum Absturz führen; Fehlerzustände (z. B. Netzwerkfehler bei Cloud-Sync) sauber abfangen.
5. **Bugfixing & Verifikation** — Alle im Audit gefundenen Probleme beheben, anschließend Typecheck und einen sauberen Bundle-Start verifizieren (Hinweis: Web-Screenshots von Tabs sind wegen der LaunchSequence oft blank — über Typecheck/Bundle statt Screenshot verifizieren).

## Relevant files
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/onboardingData.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/consentGates.ts`
- `artifacts/health-coach/components/ConsentGate.tsx`
- `artifacts/health-coach/lib/syncStorageKey.ts`
