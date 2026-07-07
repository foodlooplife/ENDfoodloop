# KI-Genauigkeitsanzeige im Foto-Logging

## What & Why
Beim KI-Foto-Logging schätzt GPT-4o Lebensmittel und Makros aus Fotos — aber Nutzer sehen heute nicht, wie sicher die KI bei einem Item ist. Wir ergänzen pro erkanntem Lebensmittel eine **visuelle Genauigkeits-/Sicherheitsanzeige** (kein Zahlenwert), damit Nutzer auf einen Blick erkennen, welche Schätzungen verlässlich sind und welche sie manuell prüfen/anpassen sollten.

Bewusst **keine Zahl** — die App enthält bereits viele Zahlen. Stattdessen eine moderne, futuristisch wirkende visuelle Skala (z. B. segmentierte Signal-/Balken-Skala oder ein „Meter"), die die Schätzungsgenauigkeit widerspiegelt.

## Done looks like
- Jedes im Review-Sheet erkannte Lebensmittel zeigt eine **visuelle Genauigkeitsanzeige** mit einem kurzen Wort-Label (z. B. „Sehr genau" / „Genau" / „Unsicher") — ohne nackte Zahl.
- Die KI liefert pro Item ein Sicherheits-/Konfidenz-Signal, das die Anzeige speist (nicht clientseitig geraten).
- Die Anzeige wirkt modern/futuristisch, ist aber **strikt monochrom** (Graustufen-Tokens), respektiert `useReducedMotion` und fügt sich in das ruhige Premium-Design ein.
- Fehlt das Konfidenz-Signal (ältere Antwort / Parsing-Fehler), degradiert die Karte sauber: Anzeige wird einfach weggelassen, der bestehende Flow bleibt unverändert.
- Bestehendes Verhalten (Portion anpassen, einzeln/alle loggen, Score-Wirkung) bleibt unangetastet.

## Out of scope
- Keine Änderung an der Score-Engine oder daran, wie geloggte Lebensmittel den Biological/Life Score beeinflussen — die Genauigkeit ist rein informativ und fließt **nicht** in den Score ein.
- Kein numerischer Konfidenz-Wert in der UI.
- Keine neuen Persistenz-Felder / kein Speichern der Genauigkeit nach dem Loggen.
- Keine Änderung am Such-/Barcode-Flow.

## Steps
1. **Konfidenz aus der KI gewinnen (Server)** — Im `/nutrition/photo-analyze`-Handler den System-Prompt so erweitern, dass GPT-4o pro Item eine grobe Sicherheits-/Genauigkeitsstufe mitliefert (z. B. ein qualitatives `confidence`-Feld wie „high"/„medium"/„low"). Antwort robust parsen, auf erlaubte Stufen normalisieren/clampen und als zusätzliches Feld pro Food zurückgeben. Vollständig rückwärtskompatibel: fehlt das Feld, wird es weggelassen, nichts bricht.

2. **Typ & Client-Parsing** — `PhotoFood` um das optionale Konfidenz-Feld erweitern und in `analyzePhoto` defensiv mitlesen (unbekannte/fehlende Werte → undefined). Keine harten Annahmen über die KI-Ausgabe.

3. **Visuelle Genauigkeitsanzeige (Komponente)** — Eine kleine, wiederverwendbare, monochrome Anzeige bauen, die die Stufe als visuelle Skala darstellt (z. B. segmentierte Signal-Balken oder schlanker „Meter"), mit kurzem deutschem Wort-Label und ohne Zahl. Modern/futuristisch ausschließlich über Form/Layout/dezente Reanimated-Bewegung lösen — **keine Farbtöne**, nur Graustufen-Tokens; `useReducedMotion` muss statisch einrasten.

4. **Einbinden in die Review-Karte** — Die Anzeige in jede Food-Karte im Review-Sheet des `PhotoFoodLogger` integrieren (passend zu Name/Portion/Makros), ohne das bestehende Layout, die Portions-Stepper oder die Log-Buttons zu stören. Fehlt das Signal, Anzeige auslassen.

## Constraints
- **Strikt monochrom** (siehe `constants/colors.ts` / `useColors`) — keine neuen Farbtöne, auch nicht für „gut/schlecht". Abstufung über Helligkeit/Form, nicht über Farbe.
- Genauigkeit ist **rein erklärend** — sie darf den deterministischen Score nicht verändern.
- Animationen über Reanimated/SVG, `useReducedMotion` respektieren (Projekt-Konvention).
- Das Foto wird weiterhin nie gespeichert; das Konfidenz-Signal lebt nur im Review-State.

## Relevant files
- `artifacts/api-server/src/routes/nutrition.ts:344-456`
- `artifacts/health-coach/lib/nutrition.ts:73-121`
- `artifacts/health-coach/components/PhotoFoodLogger.tsx:525-662`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/api-server/src/routes/__tests__/photo-analyze-coverage.test.ts`
