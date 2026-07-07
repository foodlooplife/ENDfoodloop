---
title: Content-Flywheel: Artikel, Coach & Shop verbinden
---
# Content-Flywheel: Artikel, Coach & Shop verbinden

## What & Why
Artikel, Coach-Empfehlungen und Shop-Produkte existieren isoliert nebeneinander. Ein Content-Flywheel verbindet sie: ein Artikel über Schlafqualität verlinkt auf das passende Magnesium-Produkt im Shop; der Coach erwähnt einen relevanten Artikel wenn er eine Säule erklärt; ein Produkt zeigt „Warum das funktioniert"-Artikel. Das macht die App zum wissensbasierten Ökosystem.

## Done looks like
- Artikel-Detailseite zeigt unten: „Passende Produkte aus dem Shop" (1–3 Karten, nach `pillar`-Match)
- Shop-Produktdetailseite zeigt: „Warum das funktioniert" — 1–2 verlinkte Artikel aus der DB
- Coach-Antworten enthalten bei Pillar-Erklärungen einen optionalen Artikel-Link-Chip (deterministisch aus `daily_articles`-Tabelle, kein LLM-Zusatz)
- Discover-Tab hat eine „Für dich heute"-Sektion die Artikel + passendes Produkt als kombinierte Karte zeigt (basierend auf schwächstem Pillar des Users)
- Admin kann Artikel ↔ Produkt-Verknüpfungen im Admin-Dashboard pflegen

## Out of scope
- KI-generierte Artikel-Produkt-Zuordnung (nur regelbasiert nach pillar/tags)
- User-generierter Content oder Kommentare
- SEO oder öffentliche Blog-Seiten

## Steps
1. **Artikel-Produkt-Verknüpfungstabelle** — Neue DB-Tabelle `article_product_links` (article_id, product_id, relation_type); plus automatisches Backfill via Pillar-Match-Skript für bestehende Inhalte
2. **Artikel-Detailseite: Shop-Produkt-Chips** — Unterhalb des Artikel-Inhalts werden 1–3 verknüpfte Produkte als horizontale Karten gerendert; Tap öffnet Produkt-Detail-Sheet
3. **Produkt-Detailseite: Artikel-Links** — Shop-Produkt-Modal zeigt Sektion „Wissenschaft dahinter" mit verlinkten Artikel-Kacheln
4. **Coach-Artikel-Chip** — `lib/coach.ts` hängt bei Pillar-Erklärungen einen `articleChip`-Eintrag an die Coach-Response wenn ein passender Artikel für den schwächsten Pillar des Tages existiert; Coach-UI rendert Chip als tappbare Karte
5. **Discover-Tab „Für dich heute"** — Neue oberste Sektion im Connect-Tab: kombinierte Karte aus schwächstem User-Pillar → passendem Artikel + Produkt-Empfehlung; täglich rotierend
6. **Admin-Verknüpfungs-UI** — Neue Admin-Dashboard-Seite `/content-links` zum Anlegen/Löschen von Artikel-Produkt-Verknüpfungen

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/api-server/src/routes/`
- `lib/db/src/schema/`
- `artifacts/admin-dashboard/src/pages/`