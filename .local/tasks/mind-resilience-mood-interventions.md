# Mind: Resilienz-Programm, Mood-Korrelation & Interventions-Matcher

## What & Why
Der Investor-Deck bewirbt für die Mind-Säule drei Features, die noch fehlen oder nur teilweise existieren: ein **Resilienz-Aufbauprogramm** (12-Wochen-Hormese mit dosierten Stressoren, Adaptions-Messung), eine **Mood-Biomarker-Korrelation** („deine Stimmung sinkt messbar nach Nächten mit X Schlafeffizienz UND Y g Omega-3") und ein **Biological Interventions Matcher** (40+ evidenzbasierte Interventionen, der aus dem aktuellen physiologischen Zustand die wirksamste auswählt — eine Zustandsmaschine, keine reine Content-Liste).

Heute existieren Einzelbausteine: `cognitiveForecast`, `burnoutRisk`, `dopamineState`, `mentalNextAction`, `meditationRec`, `mentalTracking` (mit `overloadIndex` = Stress + HRV) und eine Protokoll-Bibliothek. Was fehlt, ist (a) ein mehrwöchiges Programmkonzept, (b) eine echte Korrelations-Engine über die Historie und (c) ein gewichteter Zustands-Matcher über die volle Interventionsbibliothek statt der heutigen einfachen Priorisierung.

Alles bleibt deterministisch, aus vorhandenen Demo-Metriken abgeleitet, und verändert **niemals** den Biological Score.

## Done looks like
- **Resilienz-Programm:** Nutzer starten ein mehrwöchiges Programm (Hormese-Logik: progressiv dosierte Stressoren wie Kältereiz/Atemarbeit), sehen ihre aktuelle Woche/Phase, den Wochen-Auftrag und eine gemessene Adaptions-Antwort (HRV-Erholung) über die Zeit. Fortschritt + Streak sind sichtbar und persistent.
- **Mood-Korrelation:** Ein „Was beeinflusst deine Stimmung"-Insight nennt konkrete, aus der eigenen Historie abgeleitete Zusammenhänge (z. B. Schlafqualität, späte Mahlzeiten, Trainingslast, HRV) inklusive einer Konfidenz-Angabe — nur Korrelationen, die die Datenlage hergibt, sonst ein „zu wenig Daten"-Zustand.
- **Interventions-Matcher:** Statt einer festen Empfehlung wählt das System aus der vollen Interventionsbibliothek (40+) die für den heutigen Zustand am besten passende(n) aus, mit kurzer Begründung („gewählt, weil Stress hoch + Recover niedrig") und Deep-Link in den Protokoll-Player.
- Alles ist im Mind-Tab erreichbar (Plan/Track), strikt monochrom, und nutzt den vorhandenen Protokoll-Player.

## Out of scope
- Echte klinische Stimmungs-/Hormondaten — alles aus vorhandenen subjektiven Check-in-Werten + Biomarker-Proxys.
- Änderungen an der Score-Engine.
- Move/Fuel/Recover-Säulen (Cross-Pillar-Verweise sind ok, aber keine Umbauten dort).

## Steps
1. **Interventions-Matcher** — Eine deterministische, zustandsbasierte Auswahl über die volle Protokoll-/Interventionsbibliothek: bewertet jede Intervention gegen den aktuellen Zustand (Stress, Recover, Mood, Focus, Dopamin, Burnout-Risiko) und liefert ein gewichtetes Ranking mit Begründung. `mentalNextAction` zu diesem Matcher ausbauen, nicht parallel duplizieren.
2. **Mood-Korrelations-Engine** — Über die Historie deterministisch Zusammenhänge zwischen Mood und Biomarkern/Verhalten (Schlaf, Mahlzeit-Timing, Last, HRV) berechnen, inkl. Konfidenz + „zu wenig Daten"-Zustand. Auf `mentalTracking`/`overloadIndex` aufbauen.
3. **Resilienz-Programm-Engine & -State** — Mehrwöchiges Hormese-Programm modellieren (Wochenphasen, dosierte Stressoren, Adaptions-Messung via HRV-Erholung), Fortschritt/Streak persistieren (Context + AsyncStorage), an Konsistenz-/Streak-Logik der Life-Score-Seite anlehnen.
4. **Mind-Tab-UI** — Plan/Track um Programm-Karte (Woche/Phase/Auftrag/Adaptionskurve), Mood-Korrelations-Insight und den neuen Matcher (Ranking + Begründung + Deep-Link) erweitern. Meditations-Platzhalter durch echten Matcher-Vorschlag ersetzen.
5. **Determinismus- & Sicherheits-Tests** — Regressionstests: gleiche Eingaben → gleiches Matching/Programm; Korrelations-Engine fällt sauber in den „zu wenig Daten"-Zustand; Score bleibt unberührt; Safety-Layer der bestehenden Mind-Inhalte bleibt aktiv.

## Relevant files
- `artifacts/health-coach/lib/pillarEngines.ts:1369-1719`
- `artifacts/health-coach/lib/protocols.ts`
- `artifacts/health-coach/lib/data/protocols.ts`
- `artifacts/health-coach/lib/lifeScore.ts:112-184`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/app/protocol/[id].tsx`
- `artifacts/health-coach/app/checkin.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/pillarEngines.test.ts`
