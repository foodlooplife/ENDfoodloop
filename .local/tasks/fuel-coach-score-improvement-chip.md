# Coach Fuel: Score-Verbesserungs-Frage

## What & Why
Im KI-Coach-Kontext der Fuel-Säule fehlt eine direkte Schnellfrage, mit der der User sofort einen konkreten Verbesserungsvorschlag für seinen Score anfordern kann. Ziel: Der User sieht auf einen Blick den Chip "Wie kann ich meinen Score jetzt verbessern?" und bekommt nach einem Tap eine handlungsrelevante Antwort.

## Done looks like
- Im Fuel-Pillar-Kontext (AskYourTwinCard, wenn Fuel die limiting pillar ist) erscheint der neue Chip "Wie kann ich meinen Score jetzt verbessern?"
- Im FuelDetailScreen-Coach-Bereich (falls Quick-Fragen-Chips dort direkt angezeigt werden) ist die Frage ebenfalls sichtbar
- Der Coach antwortet auf diese Frage mit einer konkreten, sofort umsetzbaren Maßnahme bezogen auf den aktuellen Fuel-Score und die schwächste Fuel-Metrik (z. B. Protein-Lücke schließen, Hydration erhöhen, Fiber hinzufügen)
- Die Frage ist deterministisch — kein Score-Neuberechnung, nur Erklärung + Maßnahme

## Out of scope
- Änderung der Score-Berechnung
- Neue Coach-Personas oder Rollen
- Änderungen am Recover / Move / Mind Pillar

## Steps
1. **PILLAR_Q.fuel erweitern** — In `AskYourTwinCard.tsx` die Frage `"Wie kann ich meinen Score jetzt verbessern?"` zum `PILLAR_Q.fuel`-Array hinzufügen, sodass sie als Chip erscheint wenn Fuel die limiting pillar ist. Die bestehende Chip-Anzahl-Begrenzung (max 7) beachten — ggf. ein weniger relevantes Base-Q verdrängen.

2. **Fuel-Coach-Antwort auf Score-Verbesserung** — In `coach.ts` im Fuel-spezifischen Antwort-Generator (`generateFuelReply` o. Ä.) einen Handler für die neue Frage ergänzen: erkennt die Phrase "Score jetzt verbessern" → antwortet mit der schwächsten Fuel-Metrik als priorisierten Hebel (bereits deterministisch aus dem Pillar-Engine-Output ableitbar) + 1–2 konkreten, sofort umsetzbaren Maßnahmen. Safety-Layer bleibt unberührt.

3. **FuelDetailScreen Quick-Fragen prüfen & ergänzen** — Falls der `FuelDetailScreen` eigene Coach-Chip-Listen oder Schnellfrage-Buttons direkt im Screen rendert, dort dieselbe Frage hinzufügen, damit der User sie auch auf der Fuel-Detailseite (nicht nur im Twin) antippen kann.

## Relevant files
- `artifacts/health-coach/components/twin/AskYourTwinCard.tsx:30-101`
- `artifacts/health-coach/lib/coach.ts:49-61,599-651`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
