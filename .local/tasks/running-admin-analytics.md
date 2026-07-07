# Running — Admin-Dashboard Analytics

## What & Why
Erweitert das bestehende Admin-Dashboard (`artifacts/admin-dashboard`) um eine „Running Analytics"-Seite: aggregierte, anonymisierte Lauf-Metriken auf Plattformebene — nützlich für Investoren-Demos und Produkt-Entscheidungen. Nutzt die bestehenden Admin-API-Hooks.

## Done looks like
- Neue Sidebar-Seite „Lauf-Analytics" im Admin-Dashboard (Feather-Icon: `activity`)
- **KPI-Cards**: Gesamte Läufe diese Woche/Monat, Ø Distanz/Lauf, Ø Pace, aktivste Nutzer (Anzahl, keine Namen), beliebteste Lauftypen (Balkendiagramm)
- **Wochenkilometer-Trend**: Linienchart der letzten 12 Wochen (Plattform-Gesamt-km pro Woche) — mit Demo-Daten als Seed
- **Laufziel-Verteilung**: Donut/Balken: welche Ziele (5k/10k/Halbmarathon etc.) Nutzer am häufigsten wählen
- **Verletzungsrisiko-Heatmap**: Anteil Nutzer in Low/Medium/High Risiko-Bucket pro Woche
- **Plan-Adoption**: Anteil Nutzer mit aktivem Laufplan vs. freiem Training
- Alle Daten sind Demo-Daten (deterministische Seed-Werte, kein echter DB-Aufruf nötig für MVP) — aber die Seite ist so strukturiert, dass echte API-Hooks später einsteckbar sind
- Streng monochrom, konsistent mit den 7 bestehenden Admin-Seiten
- Typecheck sauber

## Out of scope
- Echte Datenbank-Abfragen (Demo-Daten reichen für MVP)
- Nutzer-Einzeldaten (DSGVO: nur aggregiert)
- Echtzeit-Updates

## Steps
1. **Sidebar-Eintrag** — „Lauf-Analytics" mit Icon `activity` in `layout.tsx` und Wouter-Route ergänzen
2. **Demo-Daten** — Deterministische Seed-Funktion für 12 Wochen Plattform-Lauf-Statistiken (Gesamt-km, Läufe, Ø Pace, Ziel-Verteilung, Risiko-Buckets, Plan-Adoption)
3. **KPI-Cards** — 4 Hero-Cards (Läufe/Woche, Ø Distanz, Ø Pace, Nutzer mit Plan) analog zu bestehenden KPI-Cards auf der Übersicht-Seite
4. **Trend-Chart** — SVG-Linienchart (12 Wochen km) analog zu bestehenden Balkendiagrammen; monochrom, mit Min/Max-Label
5. **Ziel-Verteilung & Risiko-Buckets** — Zwei Seite-an-Seite-Karten mit einfachen Balkendiagrammen (CSS/SVG)
6. **Plan-Adoption** — Einfache Progress-Bar-Karte: X% mit aktivem Plan

## Relevant files
- `artifacts/admin-dashboard/src/pages/admin.tsx`
- `artifacts/admin-dashboard/src/components/layout.tsx`
- `artifacts/admin-dashboard/src/App.tsx`
