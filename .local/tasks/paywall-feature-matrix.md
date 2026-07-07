# Freemium-Matrix schärfen & Test-Phase beenden

## What & Why
`TEST_PHASE_FREE_PLANS = true` verhindert gerade jede Monetarisierung. Dieser Task schaltet echte Paywalls ein, schärft die Tier-Grenzen auf ein konvertierbares Free/Athlete/Longevity-Modell und bereinigt alle Test-Phase-Ausnahmen aus der UI.

## Done looks like
- `TEST_PHASE_FREE_PLANS = false` — kein Bypass mehr; alle Entitlement-Checks laufen scharf
- Der UpsellModal zeigt echte Preise (Athlete €9,99/Mo, Longevity €79,99/Mo) statt "€0 · Testphase"
- AI Coach: Limit von 3/Tag → 5/Woche (weniger Nachrichten, aber besser geframet als wöchentliches Kontingent; Zähler in der UI sichtbar)
- Digital Twin (`digital_twin`) ist explizit als Athlete-Feature in der `FEATURE_MATRIX` eingetragen (falls noch nicht vorhanden)
- Recover- und Mind-Volldetails (Protokolle, Tiefenanalysen) sind hinter `pillar_protocol_steps` (Athlete) korrekt gesperrt; nur `pillar_overview` bleibt Free
- Alle UI-Stellen, die `TEST_PHASE_FREE_PLANS` abfragen (z.B. Tier-Wahl im Onboarding, "Testphase"-Labels), zeigen stattdessen echte Tier-Infos
- `pnpm --filter @workspace/health-coach run typecheck` bleibt grün

## Out of scope
- Änderung des Stripe- oder RevenueCat-Checkouts selbst
- UpsellModal-Redesign (eigener Task)
- Trigger-Logik (eigener Task)

## Steps
1. **TEST_PHASE_FREE_PLANS ausschalten** — Flag auf `false` setzen in `featureAccess.ts`; alle bedingten Verzweigungen darauf prüfen, ob sie jetzt korrekt greifen.

2. **Coach-Limit auf wöchentlich umstellen** — `FREE_COACH_LIMIT` von 3/Tag auf 5/Woche anpassen; `coachDailyUsage`-Logik in Context und Coach-Tab auf Wochen-Fenster umschreiben; Zähleranzeige im Coach-Tab ("3 von 5 diese Woche") ergänzen.

3. **FEATURE_MATRIX vervollständigen** — Digital Twin, Community-Challenges und alle noch fehlenden Features mit korrektem `requiredTier` eintragen; "coming soon"-Flags prüfen und ggf. auf echte Tier-Gates umstellen.

4. **Preise in UpsellModal korrigieren** — Test-Phase-Preis-Logik entfernen; echte Preisstrings aus den Tier-Definitionen ziehen (Athlete €9,99/Mo · €79,99/Jahr, Longevity €79,99/Mo).

5. **Onboarding-Tier-Wahl bereinigen** — Plan-Auswahl-Screen im Onboarding darf nicht mehr jeden Plan als "aktiv" setzen ohne Checkout; free-Tier vorauswählen, Paid-Tiers starten Trial/Checkout.

6. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` muss grün bleiben.

## Relevant files
- `artifacts/health-coach/lib/featureAccess.ts`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/UpgradeGate.tsx`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/components/onboarding/FeatureCompareModal.tsx`
