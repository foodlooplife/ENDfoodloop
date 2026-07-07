# Admin – Betriebskosten-Dashboard

## What & Why
Neue Admin-Seite „Betriebskosten" im bestehenden FoodLoop Admin Dashboard
(`artifacts/admin-dashboard`). Sie zeigt Admins transparent, wo, wann und wie viel
die App-Nutzung kostet — aufgeteilt nach den drei echten Kostentreibern:
KI/LLM (Coach + Foto-Analyse via OpenAI GPT-4o), E-Mail (Resend) und externe
Daten-APIs (USDA FoodData Central). Alle Werte sind deterministische Demo-Daten
(Seed), aber die Seite ist so strukturiert, dass sie später durch echte
API-Kosten-Hooks ersetzbar ist.

## Done looks like
- Neue Sidebar-Route „Betriebskosten" (Feather-Icon: `dollar-sign`) erscheint im
  Admin-Menü zwischen bestehenden Einträgen und ist nur für Admins erreichbar.
- **KPI-Hero-Cards** (analog zu Übersicht):
  - Gesamtkosten letzter 30 Tage (€)
  - Kosten pro MAU (€/Nutzer)
  - Teuerste Kostenkategorie (Badge)
  - Prognose aktueller Monat (€, Trend-Pfeil)
- **Kosten-Trend-Chart** (12 Wochen, Linienchart): Gesamtkosten pro Woche,
  aufgeteilt in drei Schichten (KI / E-Mail / Daten-API) — monochrom mit
  Graustufen-Füllung, gestapelt.
- **Aufschlüsselung nach Kategorie** (drei Cards nebeneinander):
  - *KI/LLM*: Coach-Nachrichten (SSE), Tagesplan-Calls, Foto-Food-Analyse —
    Anzahl Calls + geschätzte Kosten (GPT-4o Input/Output Token-Preise)
  - *E-Mail (Resend)*: gesendete E-Mails, Kosten pro Mail, Monats-Summe
  - *Daten-APIs*: USDA FoodData-Anfragen (FDC_API_KEY), Barcode-Lookups (OFF
    ist kostenlos → 0 €, trotzdem gelistet)
- **Kosten-pro-Aktion-Tabelle**: Zeilenliste der teuersten Einzelaktionen
  (Foto-Scan ≈ 0,02 €, Coach-Nachricht ≈ 0,004 €, Mail ≈ 0,001 €, …) mit Icon,
  Bezeichnung, Ø Kosten/Aufruf, Aufrufe/Tag, Tageskosten.
- Alle Werte sind deterministische Seed-Daten (mulberry32, konsistent mit
  `demoData.ts`-Daten). Kein echter API-Aufruf nötig.
- Streng monochrom, identisches Design-Vokabular wie die 8 bestehenden
  Admin-Seiten (Shadcn Card, Table, Badge; SVG-Charts inline).
- Typecheck sauber.

## Out of scope
- Echte Kosten-Tracking-Integration (z. B. OpenAI Usage API, Resend Logs) — das
  wäre ein separates Backend-Feature.
- Nutzer-individuelle Kosten (DSGVO: nur aggregiert).
- Echtzeit-Polling.

## Steps
1. **Sidebar & Route** — Eintrag „Betriebskosten" mit Icon `dollar-sign` in
   `layout.tsx` ergänzen; Wouter-Route `/costs` in `App.tsx` registrieren;
   neue Seite `src/pages/costs.tsx` anlegen.
2. **Demo-Daten** — Deterministische Seed-Funktion für 12 Wochen Kostenhistorie:
   pro Woche KI-Kosten (Coach-Calls × Token-Preis), E-Mail-Kosten (Resend-Tarif),
   Daten-API-Kosten (USDA-Calls × 0 €, Gesamtbild). Zahlen sollen realistisch
   wirken (€ 40–90/Monat bei ~500 MAU Demo-Größe).
3. **KPI-Hero-Cards** — 4 Cards (Gesamtkosten 30d / Kosten pro MAU / Top-Kategorie /
   Monats-Prognose) im gleichen Grid wie die Übersicht-Seite.
4. **Gestapelter Trend-Chart** — SVG-Linienchart (12 Wochen), drei Schichten
   KI/E-Mail/Daten mit Graustufen-Füllung g3/g5/g7; X-Achse = KW-Labels,
   Y-Achse = €; Tooltip-Label bei Hover (title-Element).
5. **Kategorie-Cards** — Drei gleich breite Cards (KI / E-Mail / Daten-API) mit
   Mini-Kennzahlen und je einer kleinen Balken-Progress-Bar (Anteil an Gesamt).
6. **Kosten-pro-Aktion-Tabelle** — Shadcn Table: Icon | Aktion | Ø €/Call |
   Calls/Tag | Tageskosten; absteigend nach Tageskosten sortiert.

## Relevant files
- `artifacts/admin-dashboard/src/components/layout.tsx`
- `artifacts/admin-dashboard/src/App.tsx`
- `artifacts/admin-dashboard/src/pages/admin.tsx`
- `artifacts/admin-dashboard/src/pages/overview.tsx`
