# Pillar-Subsystem-Fundament

## What & Why
Jede Säule (Move / Fuel / Recover / Mind) soll vom reinen Analyse-Bereich zu einem vollständigen, ausführbaren Subsystem werden. Dieser Task baut das gemeinsame Fundament, auf dem die vier Säulen-Tasks aufsetzen: Datenmodelle, Library-/Provider-Abstraktionen, interne Demo-Daten und eine einheitliche Pillar-Navigationsstruktur. So bleibt FoodLoop trotz Feature-Tiefe ruhig, konsistent und streng monochrom — und alles bleibt deterministisch aus den vorhandenen Demo-Metriken ableitbar (keine echten externen Integrationen jetzt, aber Architektur für später).

## Done looks like
- Es gibt neue Domain-Typen für Übungen, Foods, Protokolle und ausführbare Einheiten (siehe Steps).
- Für Übungen, Foods und Protokolle existiert je eine Provider-Abstraktion mit einer internen Demo-Quelle; die Architektur erlaubt später zusätzliche Quellen (`internal` heute, `api`/`partner` als vorbereitete Erweiterung), ohne die aufrufenden Screens zu ändern.
- Interne Demo-Libraries: mind. 60 Übungen, mind. 80 Foods, und Protokoll-Bibliotheken pro Säule (Fuel/Move/Recover/Mind) — alle mit Pillar-Verbindung, Ziel-/Trigger-Tags und Sicherheitshinweisen wo relevant.
- Neue ausführungsbezogene Entities (Workout-/Run-Sessions, Sätze, Food-Logs, Protokoll-Abschlüsse) werden in der zentralen State-Verwaltung gehalten und in AsyncStorage persistiert, mit Tages-Gating analog zu `loggedMeals`/`checkin` (auto-expire bei Tageswechsel wo sinnvoll).
- Abgeschlossene Aktionen (z. B. Protokoll-/Session-Completion) sind mit dem Feedback-Loop verbunden: sie wirken nachvollziehbar auf den passenden Pillar-/Biological-Score am Folgetag (deterministisch, dokumentiert) bzw. erscheinen in der History.
- Die Säulen-Detailansicht besitzt eine wiederverwendbare Struktur mit den Bereichen **Übersicht · Plan · Track · Library · History**, die jede Säule befüllen kann. Übersicht zeigt nur Score, heutigen Zustand, nächste Aktion und Top-Driver; Tiefe liegt in den anderen Bereichen.
- Alles streng monochrom (nur Graustufen-Tokens aus `constants/colors.ts`), Apple-ruhig, mobile-first; keine Feature-Wand.

## Out of scope
- Die konkreten Säulen-Features selbst (Running-/Gym-System, Meal Planner, Sleep-Coach, Breathwork-Player) — diese liegen in den vier abhängigen Säulen-Tasks.
- Echte externe APIs (ExerciseDB, Open Food Facts, USDA), echtes GPS, echte Foto-KI, echtes Backend/DB — nur Abstraktionen + Demo-Daten + Placeholder.

## Steps
1. **Domain-Typen erweitern** — Ergänze in `lib/types.ts` die Typen `Exercise`, `FoodItem`, `Protocol` (pillar-übergreifend) sowie die Ausführungs-Entities `WorkoutPlan`, `WorkoutSession`, `ExerciseSet`, `RunSession`, `FoodLog`, `PillarProtocolCompletion` (Felder gemäß angehängtem Prompt). Jede Bibliotheks-Entität trägt ein `source`-Feld (`internal` | `api` | `partner` | `expert`/`coach`).

2. **Provider-Abstraktionen** — Erstelle je einen Service für Übungen, Foods und Protokolle (z. B. `lib/providers/`), der hinter einer stabilen Schnittstelle aktuell die interne Demo-Quelle liefert und so gebaut ist, dass weitere Quellen später ergänzt werden können. Aufrufende Screens kennen nur die Schnittstelle, nicht die Quelle.

3. **Interne Demo-Libraries** — Lege deterministische Demo-Daten an: ≥60 Übungen (Strength/Running/Mobility/Recovery-Rehab/Mind-Linked, mit Muskelgruppen, Equipment, Schwierigkeit, Anleitung, Kontraindikationen), ≥80 Foods (Makros + optionale Mikros), und Protokoll-Listen pro Säule. Determinismus über die etablierten Muster (seeded mulberry32 + `hashStr`), passend zur Architektur-Doku in `replit.md`.

4. **State & Persistenz** — Erweitere die zentrale State-Verwaltung um die neuen Entities inkl. Add/Update/Complete-Funktionen und AsyncStorage-Persistenz, analog zum bestehenden `loggedMeals`/`checkin`-Muster (Datum tragen, bei Tageswechsel auto-expiren wo sinnvoll). Beachte den History-Contract: `history` endet inklusive heute.

5. **Feedback-Loop-Verknüpfung** — Definiere die deterministische, dokumentierte Wirkung abgeschlossener Aktionen auf den jeweiligen Pillar-/Biological-Score (bzw. Folgetag) und stelle gemeinsame Helfer bereit, die die Säulen-Tasks nutzen. Der Score bleibt Source of Truth; Aktionen verändern Inputs, nicht die Score-Formel.

6. **Einheitliche Pillar-Struktur** — Baue die Säulen-Detailansicht (`app/pillar/[key].tsx`) zu einer wiederverwendbaren Shell mit den Bereichen Übersicht/Plan/Track/Library/History um (z. B. segmentierte Navigation), die jede Säule mit ihren Inhalten füllt. Nutze und erweitere die monochromen Bausteine in `components/pillars/parts.tsx`.

7. **(Optional) API-Oberfläche skizzieren** — Lege im API-Server die Route-Gruppen für move/fuel/recover/mind als zukünftige externe Quelle an (read-only Library-Endpunkte), ohne die App-Laufzeit davon abhängig zu machen. Die App bleibt voll funktional über die lokalen Provider.

## Relevant files
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/pillarEngines.ts:893`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx:55-144,254-280`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/lib/protocols.ts`
- `artifacts/api-server/src/app.ts`
- `artifacts/api-server/src/routes/index.ts`
