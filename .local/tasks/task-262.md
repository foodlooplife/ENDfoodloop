---
title: Startseite als AI Health Command Center
---
# Startseite als AI Health Command Center

## What & Why
Die Startseite (Today) soll von einer Karten-Sammlung zu einem täglichen „AI Health Command Center" werden, das vier Fragen beantwortet: Wie geht es meinem Körper heute? Warum? Was soll ich konkret tun? Wie hängen Fuel × Move × Recover × Mind zusammen? Vieles existiert bereits (Score-Orb, Pillar-Grid, Operating-Plan-Timeline, Coach-Karte, Floating-Quick-Action-Button, Trend). Diese Aufgabe wertet die Startseite auf Premium-Niveau auf und nutzt das neue Onboarding-Profil sowie den Wetter-Kontext. Strikt monochrom, deutsch, Apple-Design. Die untere Navigation bleibt unverändert (aktuelle Tabs).

## Done looks like
- Persönliche Begrüßung mit echtem Nutzernamen (aus Profil, kein Platzhalter) + dynamischer Subline abhängig von Tageszeit, Schlaf/HRV/Stress, gestrigem Training/Ernährung, heutigen Arbeitszeiten, Ziel und Wetter.
- Biological-Score-Hero (bestehender Liquid-Orb) mit Score, Veränderung zu gestern, Confidence und Kurzinterpretation; Tap öffnet die Detailanalyse.
- „Today's Main Insight" — eine große AI-Insight-Karte, die Fuel/Move/Recover/Mind kombiniert.
- „One Action That Matters" — genau eine wichtigste, kleine, messbare Aktion des Tages, abhakbar mit haptischem Feedback, direkt mit dem Score-Hebel verbunden.
- Vier aufgewertete Pillar-Karten (Fuel/Move/Recover/Mind) mit Kernstatus + je klaren Aktions-Buttons, die flüssig in die jeweilige Detailseite führen.
- Tages-Timeline (Aufstehen → Frühstück → Fokus → Koffein-Cutoff → Training → Mahlzeiten → Bewegungspause → Mind-Check-in → Schlafroutine), berechnet aus Onboarding-Profil, Arbeitszeiten, Schlaf, Ernährung und Trainingsziel.
- AI-Coach-Schnellzugriff mit kontextbezogenen Schnellfragen.
- Aufgewertetes Floating-Quick-Action-Menü (Food/ Barcode/ Foto/ Workout/ Check-in/ Coach/ Wasser/ Supplement/ Gewicht/ Symptome/ Atemübung) mit Blur/Depth/Spring.
- Dezente Wearable-Sync-Status-Anzeige + dezente Wetteranzeige, die in Empfehlungen einfließt.
- Trends/Fortschritt (bestehender Verlauf) + optionaler Shop-/Empfehlungs-Teaser nur wenn sinnvoll.
- Bei fehlenden Daten: intelligente Fallbacks + Hinweis, welche Verbindung den Score verbessert. Saubere Lade-/Leer-/Fehlerzustände. Keine toten Buttons, keine kaputte Navigation.
- Typecheck grün; Bundle sauber.

## Out of scope
- Umbau der unteren Navigation (Nutzer will aktuelle Tabs behalten).
- Echte Wearable-Datensynchronisation (nur Sync-Status-Anzeige).
- Neue Score-Engine-Metriken — die Startseite komponiert nur bestehende Engines + neuen Profil-/Wetterkontext.

## Steps
1. **Greeting & Main Insight** — Begrüßung auf echten Profilnamen umstellen und die dynamische Subline + eine kombinierte „Main Insight"-Karte aus den bestehenden Pillar-/Score-Engines (plus Profil- und Wetterkontext) deterministisch ableiten.
2. **One Action That Matters** — Die wichtigste Tagesaktion als eigene, abhakbare Karte mit haptischem Feedback umsetzen, abgeleitet aus dem schwächsten Pillar/Score-Hebel.
3. **Pillar-Karten & Übergänge** — Die vier Pillar-Karten zu Kern-Status + Aktions-Buttons aufwerten, mit flüssigem Übergang in die Detailseiten.
4. **Timeline & Coach-Schnellzugriff** — Tages-Timeline aus Onboarding/Arbeitszeiten/Schlaf/Ernährung/Training berechnen; Coach-Karte mit kontextbezogenen Schnellfragen.
5. **Quick-Action-Menü** — Floating-Action-Menü auf den vollständigen Aktionssatz erweitern, hochwertig animiert (Blur/Depth/Spring), jede Aktion echt verdrahtet.
6. **Wetter & Sync-Status** — Dezente Wetteranzeige (aus dem Wetter-Layer) + Wearable-Sync-Status einbauen; Wetter fließt in Empfehlungen/Subline ein.
7. **Zustände & Verifikation** — Lade-/Leer-/Fehler-/Fallback-Zustände finalisieren; Typecheck + sauberer Bundle-Start. Hinweis: Screenshots zeigen oft nur das LaunchSequence-Overlay — über Typecheck + sauberen Bundle verifizieren.

## Architektur-Hinweise
- Untere Navigation bleibt unverändert (aktuelle Tabs).
- Strikt monochrom, deutsch, Apple-Design; nur Reanimated/SVG/gradient/blur. Alle Score-Mathematik 0–100 geclamped.
- Startseite ist deterministisch und komponiert bestehende Engines — kein heimliches Verändern des Scores; Wetter ist reiner Kontext.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`