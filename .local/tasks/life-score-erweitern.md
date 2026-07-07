# FoodLoop Life Score

## What & Why
Erweitere den bestehenden deterministischen Biological Score zu einem übergeordneten **FoodLoop Life Score**, der die vier Pillars (Recover/Move/Fuel/Mind) um drei neue Teil-Scores ergänzt: **Consistency**, **Social/Community** und **Lifestyle**. Ziel: ein verständlicherer Gesamtwert 0–100, der das ganze Ökosystem abbildet, ohne die wissenschaftliche Seriosität oder die bestehende Score-Mechanik zu verlieren.

## Done looks like
- Der große Wert auf Today/Score-Detail heißt weiterhin sichtbar 0–100, ist jetzt aber als „Life Score" gerahmt und setzt sich aus 7 Komponenten zusammen: Recover, Move, Fuel, Mind, Consistency, Social/Community, Lifestyle.
- Jeder der drei neuen Teil-Scores ist deterministisch aus bereits vorhandenen Demo-Daten/Logs ableitbar (Consistency aus Check-in-/Aktions-Streaks, Social aus Community-Aktivität & Buchungen, Lifestyle aus Schlafrhythmus/Meal-Timing/Bildschirm-/Recovery-Verhalten) — keine erfundenen Metriken.
- Score-Detail zeigt die neue Gewichtungs-Aufschlüsselung aller Komponenten transparent an (inkl. der bekannten Pillar-Gewichte) und erklärt „Warum dieser Score?".
- Today zeigt: großer Life Score + Tagesinterpretation + Trend vs. gestern + wichtigste Ursache + wichtigste Handlung heute.
- Bestehende Pillar-Logik, Determinismus und alle bestehenden Score-Tests bleiben grün; die neuen Teil-Scores haben eigene Tests.

## Out of scope
- Echte Wearable-/Kalender-/Blutwert-Integrationen (bleiben Demo-Daten).
- Gamifizierte Badges/Belohnungen (separater Rewards-Task).
- Visuelles 4D-Redesign der Ringe (separater Design-Task).

## Steps
1. **Neue Teil-Score-Engine** — Erweitere die Score-Engine um deterministische `Consistency`-, `Social`- und `Lifestyle`-Teil-Scores, die ausschließlich aus vorhandenen Demo-Metriken, Check-in-/Aktions-Historie und Community-/Booking-Daten berechnet werden. Definiere die neue Gesamtgewichtung so, dass die vier Pillars ihren wissenschaftlichen Kern behalten und die drei neuen Scores ergänzend (nicht dominierend) einfließen.
2. **Datentypen & Aggregation** — Ergänze die Domain-Typen um die neuen Teil-Score-Ergebnisse und die zusammengesetzte Life-Score-Struktur; halte den bestehenden `ScoreResult`-Pfad rückwärtskompatibel.
3. **Score-Detail-Aufschlüsselung** — Zeige alle 7 Komponenten mit Gewichtung, Trend und „wichtigste Ursache/Handlung" im bestehenden Score-Detail-Screen.
4. **Today-Integration** — Verankere Life Score + Interpretation + Trend + Top-Ursache + Top-Aktion im Today-Hero.
5. **Tests** — Deterministische Unit-Tests für jeden neuen Teil-Score und für die Gesamtgewichtung; sicherstellen, dass die bestehenden Score-/Pillar-Tests unverändert grün bleiben.

## Relevant files
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/scoreImpact.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/score-detail.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/ScoreTrend.tsx`
- `artifacts/health-coach/lib/scoreImpact.test.ts`
