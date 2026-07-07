# Paywall-Trigger nach dem Aha-Moment

## What & Why
Die Paywall sollte erst erscheinen, wenn der Nutzer den Wert bereits gespürt hat — nicht beim ersten Öffnen einer gesperrten Funktion. Dieser Task baut drei kontextuelle Trigger ein, die die Upgrade-Einladung genau im richtigen Moment zeigen.

## Done looks like
- **Trigger 1 — 7-Tage-Trend:** Im Score-Detail-Screen erscheint nach 7 Tagen Nutzung eine proaktive Einladung: Die 30-/90-Tage-Kurve ist angedeutet (verschwommen/gestrichelt), darunter ein CTA "Sieh deinen vollen Verlauf — 7 Tage gratis". Kein harter Block; der Nutzer muss nicht zuerst auf den gesperrten Button tippen.
- **Trigger 2 — Coach-Limit erreicht:** Wenn das wöchentliche Frei-Kontingent aufgebraucht ist, erscheint nach der letzten Antwort des Coaches (nicht davor) eine Upgrade-Card im Chat-Verlauf — kein abrupter Block, sondern eine eingebettete Einladung.
- **Trigger 3 — Erstes Protokoll abgeschlossen:** Nach dem Abschluss der ersten Breathwork- oder Move-Session erscheint ein Bottom-Sheet: "Du hast deinen Score bewegt. Sieh, wie er sich über Zeit entwickelt." mit Trial-CTA.
- Alle drei Trigger erscheinen **maximal einmal pro Session** (kein Spam); nach Dismissal für 7 Tage nicht erneut.
- Kein Trigger wird ausgelöst, wenn der Nutzer bereits Athlete oder Longevity ist.
- `pnpm --filter @workspace/health-coach run typecheck` bleibt grün.

## Out of scope
- Das visuelle Design der Upgrade-Modals selbst (eigener Task)
- Änderungen an der Feature-Matrix oder Pricing (eigener Task)
- Push-Notifications als Trigger

## Steps
1. **Trigger-State-Management** — In `FoodLoopContext` (oder einem eigenen `usePaywallTriggers`-Hook) einen kleinen Zustand für "bereits getriggert" pro Schlüssel + Cooldown-Datum anlegen; in AsyncStorage persistieren.

2. **Trigger 1: Score-Trend-Einladung** — In `score-detail.tsx`: Wenn der Nutzer Free-Tier ist und ≥7 Tage Daten vorhanden sind, die 30d-Kurve angedeutet darstellen (SVG-Gradient fade-out oder gestrichelte Linie) und einen Inline-Upgrade-Nudge unter dem Chart platzieren. Kein separates Modal — direkt in den Screen integriert.

3. **Trigger 2: Coach-Limit-Card** — In `coach.tsx`: Wenn `isAtLimit` nach dem letzten Senden auf `true` wechselt, eine `UpgradeCard`-Komponente als letztes Chat-Element in die Nachrichtenliste einfügen (nicht als Modal). Die Card zeigt verbleibendes Kontingent und Trial-CTA.

4. **Trigger 3: Post-Protokoll-Sheet** — Nach erfolgreichem Abschluss einer Breathwork- oder Move-Guided-Session (Completion-Event im jeweiligen Player) ein Bottom-Sheet zeigen, das den Score-Trend als Motivation nutzt. Sheet hat "Jetzt testen" und "Später" — Dismissal setzt 7-Tage-Cooldown.

5. **Cooldown-Guard** — Gemeinsame Helper-Funktion `shouldShowPaywallTrigger(key)` + `markPaywallTriggered(key)` die Cooldown und Premium-Status prüft; alle drei Trigger nutzen denselben Guard.

6. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` muss grün bleiben.

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/score-detail.tsx`
- `artifacts/health-coach/components/ScoreTrend.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/lib/featureAccess.ts`
- `artifacts/health-coach/hooks/useEntitlement.ts`
