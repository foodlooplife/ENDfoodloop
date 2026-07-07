# Mind IA-Redesign: 4 klare Tabs

## What & Why
Die aktuelle Mind-Struktur hat 6 Tabs (Übersicht, Plan, Einblicke, Messen, Bibliothek, Verlauf), die inhaltlich überlappen: Protokolle erscheinen sowohl unter Plan als auch Bibliothek, Messen ist faktisch ein Check-in-Ergebnis, nicht ein eigener Bereich. Die neue Zielstruktur hat nur noch 4 Tabs mit klarer Trennlinie: Übersicht (Status + nächste Aktion), Track (alles Aktive), Einblicke (Muster/Interpretationen), Verlauf (Chronik).

## Done looks like
- Mind hat exakt 4 Tabs: **Übersicht · Track · Einblicke · Verlauf**
- Die Tabs **Plan, Messen und Bibliothek** existieren nicht mehr als Navigationspunkte
- **Übersicht** zeigt: heutiger Mind Score, mentale Statuskarte, wichtigste nächste Aktion + kurze Begründung
- **Track** enthält alle aktiven Mind-Protokolle: täglicher Check-in, Atemübungen, Meditationen, Fokus-Protokolle, Journaling, Digital Sunset / Phone-free Morning; Bibliothek-Inhalte sind als Such-/Filterbereich innerhalb von Track integriert
- **Einblicke** zeigt ausschließlich Muster, Korrelationen und persönliche Learnings (z. B. "Nach Box-Atmung schläfst du schneller ein") — keine Start-Buttons als Hauptfunktion
- **Verlauf** listet abgeschlossene Mind-Aktionen chronologisch (Check-ins, Atemübungen, Meditationen, Journaling) mit Datum, Uhrzeit, Dauer und optionalem Effekt
- Kein Feature wird gelöscht — alles wird nur logisch umgehängt
- Typecheck besteht (`pnpm --filter @workspace/health-coach run typecheck`)

## Out of scope
- Neue Protokolle oder Metriken einführen
- Score-Engine oder pillarEngines.ts anfassen
- Design-Änderungen außerhalb der Tab-Struktur (Farben, Typografie)

## Steps
1. **Tab-Konstante in `pillar/[key].tsx` auf 4 Einträge reduzieren** — `TABS`-Array für die `mind`-Pillarsäule auf `['uebersicht', 'track', 'insights', 'history']` trimmen; die Tab-Labels im SegmentedTabs entsprechend auf "Übersicht", "Track", "Einblicke", "Verlauf" setzen. `plan` und `library` aus dem gemeinsamen Array entfernen; `messen`/`track` wird zum neuen "Track"-Tab umbenannt.

2. **Übersicht-Tab anpassen** — `OverviewTab` für Mind um die mentale Statuskarte und die wichtigste nächste Aktion + Begründung ergänzen. Die vorhandenen Metriken aus dem ehemaligen "Messen"-Tab (Stress, Stimmung, Fokus, Energie als heutige Werte) können hier als kompakte Statuskarte erscheinen.

3. **Neuen Track-Tab zusammenführen** — In `MindFeatures` den `view="track"`-Zweig so erweitern, dass er alle Inhalte des ehemaligen Plan-Tabs (AtemPlayer, FokusProtokolle, JournalPrompt, Interventions-Matcher, DigitalSunset/Phone-free-Morning, Resilienz-Programm) aufnimmt. Bibliothek-Inhalte als kollabierbare Such-/Filtersektion am Ende des Track-Tabs integrieren, nicht als eigenen Tab. Die Reihenfolge: Check-in zuerst, dann geführte Protokolle.

4. **Einblicke-Tab bereinigen** — Im `view="insights"`-Zweig sicherstellen, dass kein Start-Button oder aktiver Tracking-Flow als Primärfunktion erscheint. Die bestehenden Analyse-Cards (Überlastungs-Trend, Kognitive Tagesprognose, Burnout-Früherkennung, Stimmungs-Biomarker-Korrelation, Dopamin-Balance) bleiben; sie werden ggf. um einen Kontext-Satz ergänzt, der das Muster in Alltagssprache erklärt ("Nach deiner Box-Atmung gestern Abend…"-Format).

5. **Verlauf-Tab unverändert lassen / prüfen** — `HistoryTab` für Mind bereits vorhanden; sicherstellen, dass Check-ins, Atemübungen, Meditationen und Journaling-Einträge alle dort auftauchen und die Felder Datum, Uhrzeit, Dauer und optionaler Effekt befüllt sind. Falls Einträge fehlen, History-Rendering entsprechend ergänzen.

6. **Typecheck + TS-Bereinigung** — Alle entfernten Tab-Keys aus Union-Typen, Switch-Statements und bedingten Renders entfernen. `pnpm --filter @workspace/health-coach run typecheck` muss fehlerfrei durchlaufen.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/components/pillar/MindFeatures.tsx`
- `artifacts/health-coach/components/pillar/HistoryComponents.tsx`
