# Fuel AI Coach Slot & Routine-System

## What & Why
Unterhalb des Fuel Hero Score-Fensters in der Fuel-Detailansicht erscheint ein futuristischer KI-Coach-Slot. Nutzer können direkt Fuel-spezifische Fragen stellen oder vorgeschlagene Schnellaktionen antippen – ohne erst zum Coach-Tab navigieren zu müssen. Kernstück ist der „Routine erstellen"-Flow: Die KI staffelt alle Fuel-Tracking-Ziele in eine logische Tagesroutine (z. B. nach dem Aufstehen wiegen → 0,5 L Wasser → Supplements). Die Routine ist anpassbar per Chat-Feedback, wird gespeichert und erscheint auf dem Home-Screen als „Nächste Aktionen" mit einem Schnelldurchlauf-Popup, das alle Routineschritte in einem Zug abhaken lässt und die Daten automatisch in Fuel loggt.

## Done looks like

**Fuel Coach Slot:**
- Direkt nach dem `FuelHeroCard`-Block gibt es eine neue Sektion „KI-Coach" (futuristisch, monochrom, glass/blur Ästhetik passend zum App-Design).
- 4–5 Fuel-spezifische Vorschlag-Chips sind immer sichtbar, z. B.: „Routine erstellen", „Hydration optimieren", „Supplement-Timing", „Mahlzeiten planen", „Protein-Ziel heute".
- Chip-Tap oder Freitext öffnet ein Bottom-Sheet (inline, kein Tab-Wechsel) mit gestreamter Coach-Antwort über die bestehende XHR-SSE-Pipeline. Fällt auf den deterministischen Coach zurück bei fehlendem Consent / Netz.
- Alle Chips senden kontextualisierte Prompts (aktueller Fuel-Score, verbleibendes Protein, Hydration, Supplement-Adherence).

**Routine erstellen & anpassen:**
- „Routine erstellen" generiert aus den aktiven Fuel-Tracking-Zielen des Nutzers eine zeitlich geordnete Routine (Gewicht nach dem Aufstehen → 0,5 L Wasser → Supplements → erste Mahlzeit inkl. Protein), dargestellt als vertikale Timeline-Karten (Nummer-Badge + Schritt, monochrom).
- Unter der vorgeschlagenen Routine gibt es zwei Aktionen: „Passt für mich" (speichern) und ein Eingabefeld / „Anpassen", mit dem der Nutzer in natürlicher Sprache Feedback gibt (z. B. „Ich trinke morgens keinen halben Liter, lieber 0,3 L" oder „Supplements nehme ich abends"). Die KI antwortet mit einer überarbeiteten Routine im selben Sheet — beliebig viele Anpassungsrunden, bis der Nutzer speichert.
- Die gespeicherte Routine wird strukturiert persistiert (Schritte mit Typ: Wiegen / Wasser mit Menge / Supplement mit Label / Mahlzeit etc., Reihenfolge, Zeitfenster wie „nach dem Aufstehen"). Die Struktur wird deterministisch aus der Coach-Antwort geparst; jeder Schritt ist einem konkreten Logger-Effekt zugeordnet. AsyncStorage-Persistenz über den FoodLoopContext.
- Eine bestehende Routine kann im Fuel Coach Slot jederzeit erneut angepasst oder gelöscht werden.

**Home „Nächste Aktionen":**
- Solange eine gespeicherte Routine für heute noch offene Schritte hat, erscheint auf dem Home-Screen (im Tagesplan-Bereich) eine prominente Routine-Karte „Nächste Aktionen" mit Namen der Routine (z. B. „Morgenroutine") und Fortschritt (z. B. „0 von 4 erledigt").
- Tap auf die Karte öffnet das **Schnelldurchlauf-Popup**: ein Modal mit allen Routineschritten als Checkliste — kein Navigieren zu Fuel nötig.
- Jeder Schritt kann: abgehakt werden (✓), angepasst werden (z. B. Wassermenge ändern, anderes Gewicht eintragen — Gewicht braucht ein Zahlenfeld), oder übersprungen werden („nicht eingenommen", z. B. wenn kein Kreatin mehr da ist). Übersprungene Schritte zählen als erledigt, loggen aber nichts.
- Beim Abschließen des Popups werden alle abgehakten Schritte automatisch in Fuel übernommen: Gewicht via `logWeight`, Wasser via `addFuelIntake` (hydration), Supplements via `addFuelIntake` (supplement), Mahlzeiten via bestehende Meal-Logger. Idempotent: dieselbe Routine kann pro Tag nur einmal vollständig geloggt werden (stabile IDs pro Tag+Schritt, kein Doppel-Logging bei erneutem Öffnen).
- Sind alle Schritte des Tages erledigt (oder übersprungen), verschwindet die „Nächste Aktionen"-Karte vom Home-Screen. Am nächsten Tag erscheint sie wieder mit frischen, offenen Schritten.
- Vollständig monochrom (g1–g7), `useReducedMotion` respektiert, Toast-Bestätigung nach Abschluss.

## Out of scope
- Persistenz der freien Coach-Antworten im globalen Chat-Verlauf (der Slot ist ephemer, nur die Routine wird gespeichert).
- Mehrere parallele Routinen (genau eine Fuel-Routine; Erweiterung auf andere Säulen später).
- Push-/Lokale Benachrichtigungen zur Routine-Erinnerung.
- Neue API-Endpunkte (nutzt den bestehenden Coach-Stream).
- Änderungen an `colors.ts`, `scoreEngine.ts` oder der Score-Berechnung — die Routine loggt nur über bestehende Context-Logger, der Score reagiert von selbst.

## Steps

1. **Routine-Datenmodell & Context** — Typen für `FuelRoutine` (Name, geordnete Schritte mit Typ `weigh | hydration | supplement | meal | custom`, Menge/Label, Zeitfenster) und Tages-Fortschritt (`done | skipped` pro Schritt, gekeyed auf Datum) in `lib/types.ts`. State + AsyncStorage-Persistenz im `FoodLoopContext` (Persisted-Interface erweitern), inkl. Aktionen: Routine speichern/aktualisieren/löschen, Schritt für heute abhaken/überspringen, und ein idempotenter „Routine abschließen"-Pfad, der die Logger (`logWeight`, `addFuelIntake`, Meal-Logger) mit stabilen Tages-IDs aufruft.

2. **`FuelCoachSlot`-Komponente** — Neue Datei unter `components/pillar/`: Sektion mit Titel, Vorschlag-Chips und Freitextfeld; Chip-Definitionen mit `buildPrompt(ctx)` aus aktuellem Fuel-Status. Bottom-Sheet mit gestreamter Coach-Antwort via `streamCoachMessage`, Fallback deterministisch.

3. **Routine-Flow im Sheet** — „Routine erstellen"-Prompt listet die aktiven Fuel-Ziele; die Antwort wird in strukturierte Schritte geparst und als Timeline-Karten gerendert. Darunter „Passt für mich" (speichert in Context) und ein Anpassen-Eingabefeld, das Nutzerfeedback + bisherige Routine als Folgeprompt an den Coach sendet und die überarbeitete Routine rendert (mehrfach iterierbar). Deterministischer Fallback: ohne LLM wird eine sinnvolle Standard-Routine aus den Fuel-Zielen regelbasiert gebaut.

4. **Integration in `FuelDetailScreen`** — `FuelCoachSlot` direkt nach `FuelHeroCard` im Overview-Tab einbinden; bei bestehender Routine zeigt der Slot diese an mit Optionen „Anpassen" / „Löschen".

5. **Home-Karte „Nächste Aktionen"** — Auf dem Today-Screen (`app/(tabs)/index.tsx`) im Tagesplan-Bereich eine Routine-Karte rendern, wenn die gespeicherte Routine heute offene Schritte hat: Name, Fortschritt, Tap öffnet das Schnelldurchlauf-Popup. Karte verschwindet, sobald alle Schritte erledigt/übersprungen sind.

6. **Schnelldurchlauf-Popup** — Modal mit der Schritt-Checkliste: abhaken, Wert anpassen (Zahlenfeld für Gewicht, Stepper für Wassermenge), „nicht eingenommen"-Skip pro Schritt. „Fertig"-Button ruft den idempotenten Abschluss-Pfad im Context auf, loggt alle abgehakten Schritte automatisch in Fuel, zeigt Toast und schließt.

7. **Verifikation** — Typecheck (Expo-Workflow vorher neu starten wegen typed routes), Bundle-Check; Persisted-Interface-Erweiterung gegen bestehende Hydrate-Merge-Logik prüfen (returning users bekommen die neuen Felder mit Defaults).

## Relevant files
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
- `artifacts/health-coach/components/pillar/pillarStyles.ts`
- `artifacts/health-coach/lib/coachStream.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/lib/fuelPlanner.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
