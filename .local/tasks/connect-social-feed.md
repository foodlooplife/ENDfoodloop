# Connect Social (Health-Feed)

## What & Why
Kapitel 06 des Bauplans („Instagram für Fitness ohne toxische Metriken") ist bislang nur konzeptuell vorhanden. Es fehlt eine echte Social-Ebene in Connect: ein Health-Feed, ein gesundes Reaktionssystem, ein Post-Erstellungs-Flow, direkt buchbare Posts und AI-basiertes Activity-Matching — alles privacy-first ohne öffentliche Follower-Zahlen.

> **Wichtiger Hinweis / mögliche Richtungs-Spannung:** Das Produkt hat Connect und Community bewusst zu einem privacy-first „Health-Action-Layer" verschmolzen (keine öffentlichen Follower, keine Vanity-Metriken). Diese Aufgabe baut die Social-Ebene streng in diesem Geist (keine Like-Counts, keine öffentlichen Followerlisten). Falls die Social-Ebene gar nicht gewünscht ist, sollte diese Aufgabe abgelehnt werden.

## Done looks like
- Ein Health-Feed zeigt Partner-Posts und (opt-in) Nutzer-Achievements; rein gesundheitsorientiert, ohne öffentliche Follower-/Like-Zahlen.
- Ein Reaktionssystem mit mehreren qualitativen Reaktionen (statt eines einzelnen Likes) ist nutzbar und persistiert.
- Nutzer können selbst Posts erstellen (Kategorie, Text, optional Bild) über einen klaren Flow.
- „Bookable Posts": Partner-Posts führen direkt in den bestehenden Buchungs-Flow.
- AI Activity Matching schlägt passende Menschen/Gruppen anhand des Health-Scores (Intensitäts-Band) vor und nutzt die bestehende deterministische Matching-Logik.
- Social-Privatsphäre ist gewahrt: opt-in Sichtbarkeit, keine öffentlichen Follower, kein toxisches Ranking.

## Out of scope
- Öffentliche Follower-Zahlen, Like-Counts oder globale Vanity-Leaderboards.
- Echtzeit-Chat/DMs.
- Moderations-Backend (separate Admin-Aufgabe).

## Steps
1. **Feed-Datenmodell & Demo-Daten** — Feed-/Post-/Reaktions-Typen finalisieren (vorhandene `CommunityPost`/`FeedPost`-Typen nutzen) und deterministische Demo-Posts seeden.
2. **Health-Feed-Screen** — Feed in der Connect-Ebene rendern: Partner-Posts + opt-in Achievements, monochrom im bestehenden Design.
3. **Reaktionssystem** — Mehrere qualitative Reaktionen statt Like; Reaktion über bestehende Persistenz speichern.
4. **Post-Erstellung** — Flow zum Erstellen eines Posts (Kategorie, Text, optionales Bild) inkl. Persistenz.
5. **Bookable Posts** — Partner-Posts mit Buchungs-CTA in den bestehenden Buchungs-Flow verdrahten.
6. **AI Activity Matching** — Bestehende `loopMatch`-Logik nutzen, um passende Gruppen/Menschen im Feed/Discover anzuzeigen.

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/partner/[id].tsx`
- `artifacts/health-coach/components/connect/parts.tsx`
