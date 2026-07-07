# Fuel Score-Erklärer unter dem Hero

## What & Why
Direkt unterhalb des FuelHeroCard (aber oberhalb der Tab-Leiste) erscheint eine neue `FuelScoreExplainer`-Sektion. Sie zeigt dem Nutzer auf einen Blick, **warum** sein Fuel-Score den aktuellen Wert hat — welche Metriken ihn hochziehen und welche ihn bremsen.

Heute erklärt der Hero-Card nur den Status-Text grob ("Fuel stabil"). Der Nutzer versteht nicht, warum er 63 Punkte und nicht 80 hat. Mit dem Erklärer sieht er sofort: "Mahlzeit-Timing zieht mich um 8 Punkte runter, Protein ist fast im Ziel."

## Done looks like
- Unterhalb des FuelHeroCard (und oberhalb der Tab-Bar) erscheint eine Karte mit Titel „Warum dein Score [X] ist"
- Jede der 6 Fuel-Metriken (Protein, Ballaststoffe, Hydration, Kalorienbalance, Mahlzeit-Timing, Supplemente) wird als Zeile dargestellt:
  - Metrik-Name (Deutsch)
  - Mini-Balken (Breite = Metrik-Score, 0–100)
  - Zahl (Metrik-Score gerundet) + Gewichtungs-Anteil am Gesamtscore (z. B. „×20 %" = 20 % Gewicht)
  - Icon: Häkchen wenn Score ≥ 70, Pfeil-hoch wenn < 70
- Eine kurze Zusammenfassung oben: z. B. „Protein und Hydration laufen gut. Mahlzeit-Timing kostet dich heute die meisten Punkte."
- Die Komponente ist streng monochrom (g1–g7 aus `colors.ts`, keine Farbtöne)
- `useReducedMotion` wird respektiert (kein Einlaufanimation wenn aktiv)

## Out of scope
- Änderungen an der Score-Engine oder an `scoreEngine.ts`
- LLM-Calls oder Streaming — die Erklärung ist rein deterministisch aus `pillar.metrics`
- Änderungen an anderen Pillar-Screens (Recover, Move, Mind)
- Dark Mode

## Steps

1. **Metrik-Mapping definieren** — In `FuelDetailScreen.tsx` eine lokale Konstante anlegen, die jeden `pillar.metrics[].key` auf deutschen Namen + Gewicht (%) mappt (Protein=20%, Ballaststoffe=15%, Hydration=15%, Kalorienbalance=15%, Mahlzeit-Timing=15%, Supplemente=20%). Das Gewicht dient rein zur Anzeige.

2. **Zusammenfassungssatz generieren** — Eine pure Hilfsfunktion `buildFuelScoreSummary(metrics)` schreiben (inline in der Datei), die deterministisch auf Deutsch beschreibt: welche Metriken gut laufen (Score ≥ 70) und welche die meisten Punkte kosten (Score < 50 und/oder niedrigstes Gewicht×Score-Produkt).

3. **`FuelScoreExplainer`-Komponente bauen** — Neue Unterkomponente in `FuelDetailScreen.tsx`. Props: `pillar` (ScoreResult pillars.fuel) und `fuelScore` (number). Rendert: Überschrift mit Score, Zusammenfassungssatz, Metrik-Zeilen mit Mini-Balken, Icons und Gewichts-Label. Strikt monochrom, Reanimated Einblend-Animation (respektiert `useReducedMotion`).

4. **Einbinden** — `<FuelScoreExplainer>` im Render-Baum von `FuelDetailScreen` zwischen `<FuelHeroCard>` und `<View style={{ marginTop: 20 }}><FuelTabBar ...>` einbauen (ca. Zeile 288–290 in `FuelDetailScreen.tsx`).

5. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` ausführen und alle Fehler beheben.

## Relevant files
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx:270-540`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
