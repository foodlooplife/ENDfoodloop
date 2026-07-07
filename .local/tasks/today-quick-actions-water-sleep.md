# Wasser & Schlaf als echte Quick Actions

## What & Why
Im Today-Screen führen die Quick-Loop-Aktionen „Wasser" und „Schlaf" aktuell auf exakt dieselben Routen wie „Essen" (`/pillar/fuel?tab=track`) bzw. „Check-in" (`/checkin`) – ohne eigenen Fokus. Sie fühlen sich wie tote/redundante Buttons an. Beide Metriken existieren bereits im Datenmodell und haben bereits funktionierende Erfassungs-UI (Hydration-Tracker im Fuel-Track-Tab, Schlafqualität-Frage im Check-in) – diese Aufgabe verdrahtet die Quick Actions so, dass sie den Nutzer direkt und ohne Umwege zu diesen bestehenden Eingaben bringen, statt nur generisch auf den übergeordneten Screen zu navigieren.

## Done looks like
- Tippen auf „Wasser" öffnet den Fuel-Track-Tab und lenkt den Fokus sofort auf den Hydration-Tracker (z. B. automatisches Scrollen/Hervorheben), sodass der Nutzer ohne Suchen einen Wasserschluck loggen kann.
- Tippen auf „Schlaf" öffnet den Check-in-Screen mit Fokus auf die Schlafqualität-Frage (z. B. automatisches Scrollen zu dieser Frage oder – falls sinnvoller – ein eigener kompakter Schlaf-Quick-Log ohne die anderen 7 Fragen).
- Beide Aktionen bleiben visuell und im Verhalten konsistent mit den übrigen Quick-Loop-Aktionen (gleiche Card-Optik, Tap-Feedback, Icon-Stil).
- Bereits am selben Tag geloggte Werte (Hydration bzw. Schlafqualität) werden nicht überschrieben, sondern korrekt fortgeführt/aktualisiert wie im bestehenden Tracker-Verhalten.
- Kein Rückschritt bei „Essen" (weiterhin allgemeiner Fuel-Track-Einstieg) und „Check-in" (weiterhin alle 8 Fragen, falls der Nutzer über den regulären Weg kommt).

## Out of scope
- Neue Datenfelder oder Änderungen an `DayMetrics`/`FuelIntake`/Score-Engine – Hydration und Schlafqualität existieren bereits.
- Wearable-basierte `sleepDuration`/`sleepEfficiency`-Erfassung (bleibt automatisch/wearable-only).
- Redesign des Hydration-Trackers oder des Check-in-Flows selbst über das für den Fokus-Sprung Nötige hinaus.
- Andere Quick-Loop-Aktionen (Essen, Lauf, Workout, Atemübung, Supplement, Connect, Ziele) — diese funktionieren bereits korrekt und bleiben unverändert.

## Steps
1. **Deep-Link-Parameter für Fokus definieren** — Der Fuel-Track-Tab und der Check-in-Screen bekommen einen Query-Parameter (z. B. `focus=hydration` / `focus=sleepQuality`), über den beim Laden gezielt zur passenden Sektion gescrollt bzw. diese hervorgehoben wird.
2. **Quick Action „Wasser" verdrahten** — Route auf `/pillar/fuel?tab=track&focus=hydration` ändern; im Fuel-Track-Tab beim Vorhandensein des Parameters zum Hydration-Tracker scrollen/ihn kurz hervorheben.
3. **Quick Action „Schlaf" verdrahten** — Route auf `/checkin?focus=sleepQuality` ändern; im Check-in-Screen beim Vorhandensein des Parameters zur Schlafqualität-Frage scrollen/sie hervorheben (Layout und Fragenreihenfolge bleiben unverändert, nur der initiale Fokus ändert sich).
4. **Konsistenzprüfung** — Sicherstellen, dass beide Deep-Links auch aus dem Quick-Loop-Sheet (Modal mit allen Aktionen) und nicht nur aus der Kurzliste funktionieren, da beide denselben `QUICK_LOOP_ACTIONS`-Eintrag nutzen.
5. **Verifikation** — `pnpm --filter @workspace/health-coach run typecheck` sowie Bundle-Verifikation der betroffenen Screens (Web-Screenshots sind wegen des Launch-Gates nicht aussagekräftig, siehe Projekt-Gotchas).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx:126-139`
- `artifacts/health-coach/app/checkin.tsx`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx:1231-1406,2306-2349`
