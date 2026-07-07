---
title: Community Share-Momente & soziale Verbindungen
---
# Community Share-Momente & soziale Verbindungen

## What & Why
Community ist gerade ein Leaderboard — aber kein soziales Objekt, das zirkuliert. User sollen stolze Momente teilen können (Score-Meilensteine, Streaks, Wrapped), und im Shop sollen sie sehen, was Gleichgesinnte nehmen. Das schafft organische Netzwerkeffekte ohne externe Social-Media-Abhängigkeit.

## Done looks like
- „Teilen"-Button auf der Score-Card und nach Streak-Milenstein (7/14/30 Tage) generiert ein Share-Image (wie Wrapped) mit Biological Score, Haupt-Pillar und FoodLoop-Logo
- Im Shop zeigen Produkte mit vielen aktiven Usern einen diskreten Social-Proof-Badge: „12 FoodLoop-User aktiv" (aggregierter Zähler, keine Namen)
- Im Community-Tab gibt es eine neue „Aktiv diese Woche"-Sektion mit anonymisierten Schnappschüssen: welche Pillars die Community gerade pusht
- Challenge-Teilnahme ist mit einem Tap teilbar: generiert eine Share-Card mit Challenge-Name, verbleibenden Tagen und eigenem Fortschritt

## Out of scope
- Direkte Nachrichten oder Freundeslisten
- Öffentliche Profile oder Social-Feeds
- Externe Social-Media-API-Integrationen (nur Native Share Sheet)

## Steps
1. **Share-Image-Generator** — Neue Utility `lib/shareCard.ts` die aus Score + Pillar-Daten ein SVG/Canvas-Bild rendert (schwarz-weiß, FoodLoop-Logo); nutzt `expo-sharing` + `react-native-view-shot` oder SVG-Export
2. **Share-Button auf Score-Card und Streak-Milestein** — Teilen-Icon auf der Biological-Score-Card auf dem Home-Screen; nach 7/14/30-Tage-Streak erscheint ein Share-Prompt
3. **Social-Proof-Zähler im Shop** — Neuer API-Endpunkt `GET /api/shop/products/:id/social-proof` gibt anonymisierten User-Zähler zurück; Shop-Produktkarte zeigt Badge wenn count ≥ 5
4. **Community-Wochenschnappschuss** — Aggregierter Endpunkt `GET /api/community/weekly-pulse` gibt zurück welche Pillars diese Woche am meisten Aktivität hatten; Community-Tab zeigt Balken-Visualisierung
5. **Challenge-Share-Card** — Challenge-Karte im Community-Tab erhält „Teilen"-Button analog zur Score-Share-Card

## Relevant files
- `artifacts/health-coach/app/(tabs)/community.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/api-server/src/routes/`
- `lib/db/src/schema/`