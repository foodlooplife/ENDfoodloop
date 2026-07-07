# Foto-Logging: Multi-Shot + Sprach-Kontext + Erklärungsflow

## What & Why
Das bestehende Foto-Logging (PhotoFoodLogger.tsx) nimmt genau ein Foto und schätzt daraus die Nährstoffe. Das ist zu ungenau und für den Nutzer unklar. Ziel: Der Nutzer kann mehrere Fotos aus verschiedenen Perspektiven machen, dazu eine kurze Text- oder Spracheingabe geben, und bekommt eine deutlich genauere KI-Nährstoffschätzung — die dann wie bisher live in den Biological Score einfließt. Das Feature soll prominent und erklärend wirken, damit der Nutzer das Potenzial versteht.

## Done looks like

- **Prominenter Foto-Button** im Track-Tab: statt eines kleinen gleichwertigen Buttons ein auffälliger, großer „Mahlzeit fotografieren"-CTA-Button mit Kamera-Icon direkt oberhalb der Suchleiste, deutlich hervorgehoben (schwarzer Hintergrund, weiße Schrift, volle Breite)
- **Erklärungsbutton im Viewfinder**: Ein kleines „?" / Info-Icon oben rechts im Kamera-Viewfinder öffnet ein Modal mit einer schrittweisen deutschen Erklärung:
  - Schritt 1: Hauptfoto von oben machen (Übersicht des Tellers)
  - Schritt 2: Seitenaufnahme für Tiefe/Volumen
  - Schritt 3: Nahaufnahme von Zutaten, die schwer erkennbar sind
  - Schritt 4: Optional — Text eingeben, was man nicht sieht (Soßen, Dressings, versteckte Zutaten)
  - Hinweis: Mehr Fotos = genauere Schätzung = bessere Score-Daten
- **Multi-Shot-Flow im Viewfinder**:
  - Nutzer macht das erste Foto → sieht sofort einen Thumbnail-Strip am unteren Bildschirmrand (horizontale Leiste mit Miniaturvorschau der aufgenommenen Fotos)
  - Buttons: „Weiteres Foto" (fügt zum Strip hinzu, max. 5), „Neu aufnehmen" (letztes löschen), „Weiter →" (geht zu Kontext-Eingabe)
  - Counter zeigt „1/5 Fotos — mehr = genauer" 
- **Kontext-Eingabe-Screen** (zwischen letztem Foto und KI-Analyse):
  - Zeigt Thumbnail-Leiste der aufgenommenen Fotos
  - Textfeld: „Was siehst du nicht? z. B. Dressing, Sauce, Zutaten darunter…"
  - Sprach-zu-Text-Button (expo-av / `expo-speech-recognition`) neben dem Textfeld — auf iOS native Diktat, auf Android Fallback auf TextInput mit Tastatur-Mikrofon
  - Kleines Info-Panel (Callout-Stil): „Beschreibung hilft der KI versteckte Kalorien zu erkennen — z. B. Öl in der Pfanne, Dressing, Soße oder mehrere Schichten."
  - CTA-Button „KI analysieren" → startet Analyse mit allen Fotos + Beschreibung
- **Server-Endpoint erweitert** (`/nutrition/photo-analyze`): nimmt jetzt `images: string[]` (Base64-Array, max. 5) + optional `description: string` entgegen. GPT-4o bekommt alle Bilder + den Text als Context. Zod-Schema in `@workspace/api-zod` und OpenAPI-Spec entsprechend updaten, Codegen neu ausführen.
- **Review-Screen** (unveränderte Logik): zeigt weiterhin die erkannten Lebensmittel mit Portionsregler und „Alle loggen" — nur die Qualität der Schätzung steigt durch mehr Input.
- Nach dem Loggen: Mahlzeiten fließen via bestehenden `addFoodLog` in `FoodLoopContext` und damit in den Biological Score — unverändert.
- Das Monochrom-Design bleibt streng schwarz/weiß — keine Farbtöne außer den bestehenden Ausnahmen.

## Out of scope
- Video-Aufnahme
- Automatisches Erkennen ohne Nutzeraktion (kein Continuous Scan)
- Cloud-Speicherung der Fotos (nur temporär im State)
- Änderung der Score-Engine oder des Fuel-Pillar-Algorithmus
- Offline-KI (bleibt server-seitig GPT-4o)

## Steps

1. **OpenAPI-Spec + Zod-Schema erweitern** — In `lib/api-spec` das `/nutrition/photo-analyze`-Schema anpassen: `body.images` (string-Array, min 1, max 5) statt `body.image` (single string), `body.description` (optionaler string). Codegen ausführen (`pnpm --filter @workspace/api-spec run codegen`). Sicherstellen, dass der bestehende `analyzePhoto`-Helper in `@workspace/health-coach/lib/nutrition.ts` das neue Format annimmt.

2. **Server-Endpoint updaten** — In `artifacts/api-server` den `/nutrition/photo-analyze`-Route-Handler auf das neue Zod-Schema umstellen. GPT-4o-Prompt-Builder erweitern: alle Images als `image_url` content parts übergeben, plus einen optionalen `text`-Part mit der Nutzerbeschreibung. Sicherstellen, dass bestehende Fehlerbehandlung (Safety, Fallback) unverändert bleibt.

3. **Prominenter Kamera-CTA im Track-Tab** — In `FoodSearchAdd` (in `app/pillar/[key].tsx`) den kleinen Kamera-Button durch einen auffälligen, breitformatigen CTA-Button ersetzen: schwarzer Hintergrund, Kamera-Icon links, Text „Mahlzeit fotografieren — KI-Nährstoffschätzung", weißer Schriftzug, volle Breite, abgerundete Ecken, über der Suchleiste positioniert. Der bisherige kleine Foto-Button neben „Barcode scannen" entfällt (konsolidiert in den CTA).

4. **Info-Modal (Erklärungsbutton) im Viewfinder** — In `PhotoFoodLogger.tsx` oben rechts im Viewfinder ein „?"-Button hinzufügen. Beim Antippen öffnet sich ein halbdurchsichtiges Bottom-Sheet (schwarzes Panel, weiße Schrift, monochrom) mit 4 nummerierten Schritten auf Deutsch. Schließbar per Tippen daneben oder „Verstanden"-Button. `useReducedMotion` respektieren.

5. **Multi-Shot-Flow in PhotoFoodLogger** — Den State `phase` um `"multi"` ergänzen. Nach dem ersten Foto-Capture: Wechsel zu einem Capture-Panel, das die aufgenommenen Fotos als horizontale Thumbnail-Leiste zeigt (max. 5, mit X-Button zum Entfernen einzelner), plus drei Aktions-Buttons: „Weiteres Foto" (führt zurück zum Viewfinder), „Letztes löschen", „Weiter →". Counter „X von 5 — mehr Fotos = bessere Schätzung" als Hint-Text einblenden.

6. **Kontext-Eingabe-Screen** — Neuen Screen/Phase `"context"` in `PhotoFoodLogger` hinzufügen: zeigt Thumbnail-Strip der Fotos, TextInput für Beschreibung, Sprach-Button (via `expo-av` Speech-to-Text auf iOS, Fallback TextInput-Keyboard-Mikrofon), kleines Info-Callout-Panel (gleicher Stil wie bestehende `Callout`-Komponente, monochrom). „KI analysieren"-Button schickt alle Fotos + Beschreibung an den Server.

7. **Typecheck + Workflow-Restart** — `pnpm --filter @workspace/health-coach run typecheck` und `pnpm --filter @workspace/api-server run typecheck` ausführen und alle Typfehler beheben. Workflow neu starten.

## Relevant files
- `artifacts/health-coach/components/PhotoFoodLogger.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx:2561-2850`
- `artifacts/health-coach/lib/nutrition.ts`
- `artifacts/api-server/src/routes/nutrition.ts`
- `lib/api-spec/openapi.yaml`
- `artifacts/health-coach/components/ui/index.ts`
- `artifacts/health-coach/constants/colors.ts`
