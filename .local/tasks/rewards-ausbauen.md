# FoodLoop Rewards

## What & Why
Baue das bestehende Wallet zu einem vollwertigen **Rewards-System** aus: Nutzer verdienen Punkte für gesundes Verhalten und lösen sie ein. Rewards sollen Shop, Connect, Community und Corporate zu einem Ökosystem verbinden.

## Done looks like
- Nutzer verdienen Punkte für deterministisch erfassbare Aktionen: Schlafziel erreicht, Training abgeschlossen, Recovery-Window eingehalten, gesunde Mahlzeit geloggt, Check-in gemacht, Atemübung gemacht, Connect-Session/Buchung abgeschlossen, Challenge beendet, konstante Woche, Score verbessert.
- Ein Rewards-Screen zeigt Punktestand, jüngste Verdienst-Einträge (Ledger) und einlösbare Optionen (Shop-Rabatte, Supplements, Partnerangebote, Recovery-Produkte, Coachings, Corporate-Benefits) — als Demo, ohne echte Zahlung.
- Punkte-Vergabe ist deterministisch und idempotent pro Aktion/Tag (keine Doppelvergabe bei Reload); Einlösung verändert den Punktestand nachvollziehbar.
- Eingelöste Rabatte sind im Shop-/Checkout-Demo sichtbar (Verknüpfung zum bestehenden Wallet-Credit-Pfad), klar als Demo gekennzeichnet.
- Verdienen/Einlösen erscheint im bestehenden Wallet-Ledger transparent (Quelle + Beschreibung).

## Out of scope
- Echte Zahlungen, echte Versicherungs-/Arbeitgeber-Erstattung (Prevention-Hub-Task).
- Gamifizierte „billige" Optik — Stil bleibt premium-monochrom.

## Steps
1. **Rewards-Engine** — Deterministische, idempotente Punkte-Vergabe für die gelisteten Aktionen, abgeleitet aus dem zentralen State (Check-ins, Aktionen, Buchungen, Challenges, Score-Trend).
2. **Ledger & Persistenz** — Punkte-/Reward-Einträge im bestehenden Wallet-Ledger-Modell ergänzen und über AsyncStorage persistieren.
3. **Rewards-Screen** — Punktestand, Verdienst-Historie und einlösbare Katalog-Optionen anzeigen (premium-monochrom).
4. **Einlösung & Shop-Verknüpfung** — Einlösen erzeugt einen Wallet-Credit/Rabatt im bestehenden Shop-/Checkout-Demo.
5. **Tests** — Deterministische Tests für Punktevergabe (idempotent), Einlösung und Ledger-Konsistenz.

## Relevant files
- `artifacts/health-coach/app/wallet.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/shopEngine.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
