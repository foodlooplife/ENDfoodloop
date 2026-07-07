# Digital Twin: Anatomie-Tap → lebende Daten

## What & Why
Der 3D-Körper ist aktuell dekorativ. Wenn Nutzer eine Zone antippen (Kopf, Brust, Rumpf, Beine), sollen sofort die relevanten Gesundheitsdaten dieser Körperregion aufklappen — Schlaf & Stress am Kopf, HRV & Herzregeneration an der Brust, Verdauung & Energie am Rumpf, Muskelbelastung & Recovery an den Beinen. Der Körper wird zur intuitiven Navigation. Das ist ein Paradigmenwechsel: vom Dekor zum Interface.

## Done looks like
- Antippen einer Zone auf dem 3D-Körper (oder 2D-Fallback) öffnet ein Bottom-Sheet (kein neuer Screen) mit:
  - **Kopf:** Schlafqualität (letzte Nacht + 7-Tage-Schnitt), Stresslevel, Mentale Energie
  - **Brust:** HRV, Herzregeneration, Resting Heart Rate Trend
  - **Rumpf:** Kalorienbalance, Protein-Adherence, Verdauungsregelmäßigkeit
  - **Beine:** Muskelbelastungs-Score, Schritte 7-Tage, Recovery-Empfehlung
- Jedes Bottom-Sheet zeigt oben den Zonen-Titel, darunter 2–3 Metriken als kompakte Wert-Karten, ganz unten ein Loopy-Satz dazu.
- Die Zone-Tap-Erkennung nutzt die bereits existierende `onZoneTap`-Logik in `DigitalTwinBody3D.tsx`; es wird nur der UI-Layer hinzugefügt.
- Streng monochrom, Bottom-Sheet im App-Standard-Stil (blur/glass).

## Out of scope
- Keine Highlight-Färbung der Körperzonen (würde das Monochrom-Gebot verletzen).
- Keine neuen Metriken — nur bereits berechnete Werte aus den Pillar-Engines.
- Kein Deep-Link zu Pillar-Screens aus dem Sheet (das ist V2).

## Steps
1. **Zonen-Daten-Mapping** — Neue Pure-Funktion `getZoneData(zone, dayMetrics, pillarOutputs)` in `lib/twinZones.ts`. Mappt die 4 Zonen auf vorhandene Metriken aus `pillarEngines` und `scoreEngine`. Output: `{ title, metrics: [{label, value, unit, trend}], loopyLine }`.
2. **Bottom-Sheet-Komponente** — Neue `TwinZoneSheet.tsx` in `components/twin/`. Nutzt das bestehende App-Muster für Bottom-Sheets (Modal oder Reanimated-basiert, je nach bestehendem Standard). Zeigt Zonen-Daten aus Schritt 1.
3. **Anbindung an DigitalTwinBody3D** — Den bestehenden `onZoneTap`-Callback in `twin.tsx` verdrahten: Zone → `getZoneData` → Sheet öffnen. 2D-Fallback `DigitalTwinBody.tsx` erhält denselben Callback.
4. **Subtile Tap-Indikator-Animation** — Kurzer Pulse-Ring (Reanimated, respektiert `useReducedMotion`) an der getappten Zone, damit das Feedback haptisch/visuell klar ist.
5. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` grün.

## Relevant files
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/components/twin/DigitalTwinBody3D.tsx`
- `artifacts/health-coach/components/twin/DigitalTwinBody.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/constants/colors.ts`
