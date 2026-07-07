# Kamera-Einstieg im Foto-Logging

## What & Why
Im Fuel → Track-Tab trägt die Sektion „Foto-Logging" ein Kamera-Icon und den Tag „INTERAKTIV", enthält aber nur Demo-Mahlzeit-Chips und ein manuelles Eingabeformular — keinen Weg zur Kamera. Der echte Einstieg für Foto-KI-Erkennung und Barcode-Scan liegt in einer anderen, weiter oben stehenden Sektion namens „Lebensmittel suchen". Nutzer erwarten die Kamera dort, wo „Foto-Logging" + Kamera-Icon stehen, finden sie aber nicht. Diese Aufgabe bringt die Kamera- und Barcode-Einstiegspunkte dorthin, wo Name und Icon sie versprechen.

## Done looks like
- In der „Foto-Logging"-Sektion (Fuel → Track) gibt es gut sichtbar die Aktionen **„Mahlzeit fotografieren"** (öffnet die Foto-KI-Kamera) und **„Barcode scannen"** (öffnet den Barcode-Scanner).
- „Mahlzeit fotografieren" öffnet den bestehenden `PhotoFoodLogger` (Foto-KI + integrierter KI-Analyse/Barcode-Toggle); erkannte Lebensmittel landen wie bisher im Fuel-Log und fließen in den Score.
- „Barcode scannen" öffnet den bestehenden Barcode-Flow; gefundene Produkte werden wie bisher geloggt.
- Auf Web bleibt das saubere Fallback-Verhalten erhalten (kein Live-Viewfinder, sondern die vorhandenen Web-Ersatzansichten) — kein Absturz, klarer Hinweis.
- Die bestehenden Demo-Chips und das manuelle Eingabeformular bleiben in der Sektion erhalten.
- Keine Doppelung: Die Kamera-/Barcode-Einstiegspunkte erscheinen nicht mehr verwirrend nur in „Lebensmittel suchen" — entweder werden die beiden Sektionen sinnvoll zusammengeführt oder klar voneinander abgegrenzt, sodass es genau einen offensichtlichen Kamera-Einstieg gibt.

## Out of scope
- Keine Änderungen an der Score-Engine oder an der Foto-KI-Analyse-Logik (`PhotoFoodLogger`, `/api/nutrition/photo-analyze`) selbst — nur die Einbindung des Einstiegspunkts.
- Keine neue Kamera-Funktionalität; ausschließlich Wiederverwendung der vorhandenen Komponenten.
- Kein Umbau des Web-Galerie-Uploads (separate Idee).

## Steps
1. **Kamera-/Barcode-Einstieg in die Foto-Logging-Sektion einbauen** — In der „Foto-Logging"-FeatureSection im Fuel-Track-Tab die beiden Aktionen „Mahlzeit fotografieren" und „Barcode scannen" ergänzen, die den bestehenden `PhotoFoodLogger` bzw. den Barcode-Scanner-Flow öffnen (gleiche Auth-Token-Beschaffung und Log-Callbacks wie in `FoodSearchAdd`). Demo-Chips + manuelles Formular bleiben darunter erhalten.
2. **Doppelten Einstieg auflösen** — Die Überschneidung mit der „Lebensmittel suchen"-Sektion bereinigen: entweder die Foto-/Barcode-Buttons dort entfernen (und Textsuche/Live-Datenbank dort belassen) oder beide Sektionen zu einer klaren Logging-Sektion zusammenführen, sodass es genau einen offensichtlichen Kamera-Einstieg gibt.
3. **Verifizieren** — Monochrom-Stil (keine Farbtöne) einhalten, Web-Fallback testen, App-Typecheck laufen lassen (vor dem Typecheck den Expo-Workflow neu starten, damit Routen-Typen aktuell sind).

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:2378-2423`
- `artifacts/health-coach/app/pillar/[key].tsx:2618-2904`
- `artifacts/health-coach/components/PhotoFoodLogger.tsx`
- `artifacts/health-coach/components/BarcodeScanner.tsx`
