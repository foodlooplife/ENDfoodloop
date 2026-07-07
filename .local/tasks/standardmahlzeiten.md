# Standardmahlzeiten – wiederverwendbare Mahlzeit-Vorlagen

## Was & Warum
Nutzer können Mahlzeiten, die sie regelmäßig essen, als persönliche Vorlagen speichern ("Standardmahlzeiten"). Ein Tap genügt, um eine Vorlage in den heutigen Track zu loggen — kein erneutes Tippen jedes Mal. Das Feature ersetzt die generische "Zuletzt verwendet"-Zeile und gibt dem Fuel-Tracking eine persönliche, intelligente Ebene. Foto/Barcode/Suche-Buttons bleiben vollständig erhalten; dies ist ein additiver Layer.

## Done sieht so aus
- Im Track-Tab erscheint nach der Makro-Zusammenfassung und vor der Mikronährstoff-Karte ein neuer Abschnitt "Standardmahlzeiten" mit Header + Subline + "Neu erstellen"-Button
- Drei Demo-Standardmahlzeiten sind vorbefüllt: "Mein Frühstück", "Post-Workout Bowl", "Abend-Snack"
- "Schnell loggen"-Button auf jeder Karte: loggt die Mahlzeit sofort (addiert Makros), zeigt einen Toast "X wurde getrackt" mit Undo-Aktion, die Makro-Balken aktualisieren sich mit Animation
- "Standardmahlzeit erstellen"-Karte + "Neu erstellen"-Button öffnen ein Bottom Sheet / Modal mit: Name-Feld, Zutaten-Liste, 4 Hinzufügen-Wege (Barcode, Suche, Manuell, Foto), Genau/Pi-mal-Daumen-Toggle, Live-Nährwert-Vorschau, Speichern-Button
- Neue Vorlagen erscheinen direkt in der Liste und sind sofort loggbar
- In der Fuel-Hero-Empfehlungskarte prüft die Mock-Logik: passt eine Standardmahlzeit zu den offenen Makro-Lücken? Wenn ja, wird sie als "HEUTE PASSEND"-Karte angezeigt mit Erklärung warum
- Foto/Barcode/Suche-Buttons sind weiterhin vollständig vorhanden und unverändert
- Strikt monochrom (schwarz/weiß/grau), Apple-Premium-Optik, Reanimated-Animationen respektieren useReducedMotion

## Out of scope
- Echte Barcode-Datenbank / echte Foto-KI in der Erstellungs-Flow (Placeholder-States / Mock-Ergebnis reicht)
- Persistenz über AsyncStorage hinaus (kein Backend erforderlich)
- Bearbeiten einer bestehenden Standardmahlzeit (nur Erstellen + Löschen per Swipe/Minus)

## Steps

1. **Typen & Kontext** — `StandardMeal`-Typ in `lib/types.ts` definieren (id, name, ingredients[], estimatedKcal, estimatedProtein, estimatedCarbs, estimatedFat). Im `FoodLoopContext` State + Persistenz für `standardMeals` hinzufügen (`addStandardMeal`, `removeStandardMeal`). Drei Demo-Einträge als Seed.

2. **StandardMealsSection-Komponente** — Neue Komponente im `pillar/[key].tsx` oder als eigene Datei: Header-Zeile ("Standardmahlzeiten" + Subline + "Neu erstellen"-Button), horizontale oder vertikale Karten-Liste der gespeicherten Mahlzeiten, "Standardmahlzeit erstellen"-Einstiegskarte. Monochrome Karten-Optik (white card, radius 16–20, SF-Pro-Typo, großzügiges Spacing).

3. **Schnell-loggen-Aktion** — "Schnell loggen"-Button ruft `addFuelIntake` / `logMeal` mit den Makros der Standardmahlzeit auf. Danach: kurze Press-Animation (scale compress via Reanimated), Makro-Balken-Update-Animation, Toast "X wurde getrackt" mit Undo-Link (entfernt den zuletzt hinzugefügten Eintrag).

4. **CreateStandardMealModal** — Bottom Sheet oder Modal: Name-TextInput, Zutaten-Liste mit Add-Buttons (Barcode → Placeholder-Screen, Suche → Placeholder mit 3 Mock-Ergebnissen, Manuell → Inline-Eingabe, Foto → Placeholder), Genau/Pi-mal-Daumen Segmented Control, Live-Nährwert-Vorschau-Karte (summiert Zutaten), schwarzer "Speichern"-Button → ruft `addStandardMeal` auf + schließt Modal + Toast "gespeichert".

5. **Integration im Track-Tab** — `StandardMealsSection` an korrekter Position einbauen: nach Makro-Zusammenfassung (`TargetBand`-Block), vor Mikronährstoff-Karte. Foto/Barcode/Suche-Buttons (`PhotoBarcodeLogger`) und `FoodSearchAdd` bleiben unverändert.

6. **Fuel-Hero-Empfehlung** — In der bestehenden Empfehlungslogik (Hero-Karte im Overview-Tab): wenn `standardMeals.length > 0` und eine Mahlzeit ≥30 g Protein hat und die tägliche Protein-Lücke noch >20 g ist, diese Mahlzeit mit Label "HEUTE PASSEND", Titel und Erklärungstext ("Basierend auf deinen Standardmahlzeiten und offenen Makros") in der dunklen Empfehlungskarte anzeigen.

## Relevante Dateien
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
