# Fuel: Portionsbearbeitung, Grammangabe & Tages-Gruppierung

## What & Why
Drei kleine, aber spürbare Lücken im Fuel-Verlauf: Nutzer können ein falsch eingegebenes Gericht nur löschen und neu einloggen (keine Bearbeitung), Foto-erkannte Mahlzeiten haben keinen direkten Gramm-Eingabefeld, und die Verlaufs-Liste wird bei vielen Einträgen unübersichtlich weil sie flach ohne Tagesgruppierung gezeigt wird.

## Done looks like
- **Portionsbearbeitung ohne Löschen (#269):** Tippen auf einen Verlaufs-Eintrag öffnet ein Bearbeitungs-Sheet mit vorausgefüllten Werten (Portionen, Mahlzeittyp); auf Bestätigung wird der Eintrag aktualisiert (neuer `LoggedMeal`-Eintrag ersetzt den alten mit gleicher ID); Score reagiert sofort.
- **Direkte Gramm-Eingabe (#265):** jede Lebensmittelkarte im Foto-Review-Sheet zeigt zusätzlich zum `0.25×`-Stepper ein Textfeld für direkten Gramm-Input; der Wert wird in eine Portionsmultiplikator umgerechnet; ungültige Eingaben werden inline abgefangen.
- **Verlauf nach Tag gruppiert (#270):** Fuel-Verlaufs-Einträge werden unter Tagesheadern gruppiert (Heute / Gestern / Datum) mit einer Makro-Tagessumme pro Header; Abschnitte sind kollabierbar; deterministische Sortierung.
- `pnpm --filter @workspace/health-coach run typecheck` besteht.

## Out of scope
- KI-gestützte Portionsschätzung.
- Syncing von Mahlzeiten mit Apple Health.

## Steps
1. **Portionsbearbeitung (#269)** — "Bearbeiten"-Tap auf Verlaufs-Eintrag öffnet PreFilled-Sheet; update-Action in Context ersetzt den Eintrag by ID; `applyActionsToDay` wird mit dem neuen Wert neu berechnet.
2. **Gramm-Eingabefeld (#265)** — Textfeld neben dem Stepper im Foto-Review-Sheet; Parsing + Clamp; Umrechnung in `servings`-Multiplikator.
3. **Tag-Gruppierung (#270)** — Verlaufs-Daten in `groupBy(date)` aufteilen; `SectionList` mit Tages-Header und Makro-Summe; kollabierbare Abschnitte mit Reanimated.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/types.ts`
