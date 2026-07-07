# FoodLoop Wrapped (Monthly & Yearly)

## What & Why
Ein Spotify-Wrapped-Pendant für FoodLoop: monatlich ein kleines, jährlich ein großes „Wrapped". Nutzer bekommen ihren Fortschritt über den Zeitraum emotional und visuell aufbereitet, mit ausdrücklich erlaubten Farben (Ausnahme vom Monochrom-Prinzip), als teilbare Story-Karten für Social Media. Das erzeugt Stolz beim Nutzer und kostenloses Marketing für FoodLoop. Das Wrapped ist im eigenen Profil ansehbar und wird zusätzlich per Monats-/Jahres-E-Mail zugestellt (kombiniert mit dem bestehenden Report-/Resend-System).

## Done looks like
- Nutzer können in ihrem Profil ihr aktuelles und vergangene Wrappeds öffnen (monatlich + jährlich).
- Das Wrapped ist ein Story-Format: mehrere Vollbild-Karten nacheinander (1 Bild pro Abschnitt, wie in der Referenz), jede mit eigener Aussage und Deep-Link zurück in den passenden App-Bereich.
- Inhalte decken ab: Erfolge aus allen 4 Pillars (Move/Fuel/Recover/Mind), eine zusammenfassende Headline-Zahl, Community-Interaktionen, verdiente Badges/Rewards, Streaks/„Tage, die zählten", plus eine Abschluss-Übersichtskarte.
- Jede Karte lässt sich als Bild teilen (natives Share-Sheet) inkl. FoodLoop-Branding, Hyperlink und Deep-Link.
- Eine Monats- bzw. Jahres-E-Mail (Resend) enthält das farbige Hero-Wrapped-Bild und einen Link, der das Wrapped in der App öffnet — idempotent pro Periode zugestellt.
- Alle Zahlen sind deterministisch aus vorhandenen Nutzerdaten aggregiert (Score-/Pillar-History, Community, Rewards, Consistency) — keine neuen Metriken, keine Neuberechnung des Scores.

## Out of scope
- Vergleichs-/Ranking-Features zwischen Nutzern (Wrapped ist bewusst individuell, nicht vergleichend).
- KI-/extern generierte Bilder — die Karten werden in der App gerendert und als Bild erfasst.
- Server-seitiges PDF (Auslieferung erfolgt als App-Link + Bild in der E-Mail).
- Änderungen am Monochrom-Prinzip der restlichen App: Farben bleiben strikt lokal im Wrapped-Feature, niemals in `colors.ts`.

## Steps
1. **Wrapped-Aggregations-Engine (Backend)** — Deterministische Logik, die für einen Nutzer und eine Periode (Monat/Jahr) die Kennzahlen aus vorhandenen Quellen zusammenfasst: Pillar-Erfolge aus Score-/Health-History, Streaks/Consistency, Community-Interaktionen, Badges/Rewards. Liefert ein typisiertes Wrapped-Datenobjekt über die OpenAPI-Contract-/Codegen-Pipeline. Persistiert nur, was nötig ist (Periode + erzeugter Snapshot für stabile Wiederanzeige); abgeleitete Werte werden nicht doppelt gespeichert.
2. **Wrapped-Story-Viewer (App)** — Vollbild-Story-UI mit mehreren Karten (Tap/Swipe weiter), farbige, emotionale Gestaltung mit lokalen Farb-Tokens, FoodLoop-Branding pro Karte, Reduced-Motion-Respekt. Jede Karte mit Deep-Link in den passenden Bereich.
3. **Profil-Einstieg** — Einstiegspunkt im Profil-Screen, über den Nutzer das aktuelle Wrapped öffnen und durch frühere Wrappeds blättern können.
4. **Social-Sharing** — Jede Karte als Bild erfassen und über das native Share-Sheet teilen, inkl. Hyperlink/Deep-Link und Branding.
5. **Monats-/Jahres-E-Mail** — Scheduler analog zur bestehenden Weekly-Review-Logik (lokale Zeitzone, idempotent pro Periode via Audit-Log-Key), neues E-Mail-Template mit farbigem Hero-Bild und App-Link.
6. **Verifizieren** — Aggregation deterministisch testen (stabile Zahlen für gleiche Eingaben), Contract-Codegen/Typecheck grün, Server-Route-Tests und Idempotenz der Zustellung absichern.

## Relevant files
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/api-server/src/routes/community.ts`
- `artifacts/api-server/src/lib/weeklyReviewScheduler.ts`
- `artifacts/api-server/src/lib/mail/mailer.ts`
- `artifacts/api-server/src/lib/mail/templates.ts`
- `lib/db/src/schema/scores.ts`
- `lib/db/src/schema/dailyHealthSummary.ts`
- `lib/db/src/schema/rewardTriggers.ts`
