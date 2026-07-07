# Klickbarkeits- & Navigations-Audit

## What & Why
Die ganze App muss vollständig klickbar sein: kein Button, Link, Chip, Icon-Button oder Listeneintrag darf ein No-Op sein („toter Button") oder an die falsche Stelle führen („falscher Button"). Ziel ist ein App-weiter Durchlauf, der jede interaktive Stelle prüft und repariert, damit der Nutzer nirgends in eine Sackgasse läuft.

## Done looks like
- Jeder interaktive Touchpoint (Buttons, CTAs, Tabs, Chips, Icon-Buttons, Cards, Listeneinträge, Sheet-Aktionen, Quick-Replies, Coach-Action-Chips) löst eine sichtbare, korrekte Aktion aus.
- Kein Tap führt ins Leere, navigiert zur falschen Route oder öffnet die falsche Detailseite.
- Zurück-/Schließen-/Dismiss-Aktionen in allen Modals und Stack-Screens funktionieren und landen am erwarteten Ort.
- „Bald"/Platzhalter-Schaltflächen sind entweder funktionsfähig oder klar als deaktiviert (nicht tippbar) gekennzeichnet — kein stiller No-Op mehr. Ausnahme: Platzhalter, für die bereits eine eigene Aufgabe existiert (Meditation, Smart-Alarm), bleiben unangetastet.
- Auch das B2B-Web (`artifacts/partner-dashboards`) ist durchgeprüft: alle Links, Filter und Tabs funktionieren.
- Typecheck der betroffenen Pakete ist grün.

## Out of scope
- Neue Features bauen (separate Aufgaben). Platzhalter, die bereits eine eigene Feature-Aufgabe haben, werden hier nicht implementiert, sondern nur sauber als „in Arbeit/deaktiviert" behandelt.
- Reines visuelles Redesign ohne Funktionsbezug.

## Steps
1. **Inventar erstellen** — Alle Screens und interaktiven Elemente in `artifacts/health-coach/app` und `components` systematisch erfassen (Tabs, Stack-Screens, Modals, Sheets) und je Element die erwartete Aktion/Route notieren.
2. **Tote Buttons finden & reparieren** — Jeden `onPress`/Link prüfen: leere Handler, auskommentierte Navigation, fehlende Routen-Ziele, deaktivierte Logik. Fehlende Aktionen sinnvoll verdrahten.
3. **Falsche Navigation reparieren** — Routen-Ziele gegen das Inventar prüfen: falsche Pillar-Keys, falsche Partner/Produkt-IDs, falsche Sub-Tab-Parameter, falsch zurückführende Dismiss-Aktionen.
4. **Modals & Back-Verhalten** — Schließen/Abbrechen/„Fertig" in allen Modals und der Stornier-/Buchungs-/Rating-Flows verifizieren und korrigieren.
5. **Platzhalter sauber kennzeichnen** — Verbleibende „Bald"-Elemente ohne eigene Aufgabe entweder verdrahten oder eindeutig als nicht-tippbar/deaktiviert darstellen.
6. **B2B-Web prüfen** — `artifacts/partner-dashboards`: alle Navigationslinks, Zeitraum-Filter und Seitenwechsel durchklicken und reparieren.
7. **Verifizieren** — Betroffene Pakete typechecken; einen vollständigen manuellen Klick-Durchlauf der Hauptflows dokumentieren.

## Relevant files
- `artifacts/health-coach/app`
- `artifacts/health-coach/components`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/connected-apps.tsx`
- `artifacts/health-coach/app/book.tsx`
- `artifacts/health-coach/app/rate.tsx`
- `artifacts/partner-dashboards/src/pages`
