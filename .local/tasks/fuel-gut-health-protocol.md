# Fuel: Darmgesundheits-Protokoll (Gut-Brain-Achse)

## What & Why
Der Investor-Deck bewirbt unter Fuel ein **Gut Health Protocol**: Tracking von Ballaststoffen, Präbiotika und fermentierten Lebensmitteln, korreliert mit Stimmung, Verdauung und kognitiver Leistung (Gut-Brain-Achse). Heute werden Ballaststoffe zwar als Score-Metrik getrackt und `supplementIntelligence` empfiehlt bei niedriger Ballaststoffzufuhr „Präbiotische Ballaststoffe" — aber ein eigenständiger Darmgesundheits-Trakt mit fermentiert/präbiotisch-Tracking und einem Gut-Brain-Insight fehlt.

Die Datenbasis ist günstig: die Lebensmittel-Bibliothek trägt bereits Tags wie `ballaststoffe`, `fermentiert`, `probiotika` und `verdauung`. Diese sollen in einem dedizierten, deterministischen Gut-Health-Feature nutzbar werden — ohne die Score-Engine unsachgemäß zu verändern.

## Done looks like
- Im Fuel-Tab gibt es einen **Darmgesundheits-Trakt**: Nutzer sehen ihre tägliche Ballaststoff-, Präbiotika- und Fermentiert-Abdeckung und können fermentierte/präbiotische Aufnahmen erfassen (analog zu Hydration/Koffein/Supplement).
- Ein **Gut-Brain-Insight** verknüpft die Darm-Inputs deterministisch mit Stimmung/Verdauung/kognitiver Leistung aus vorhandenen Metriken („mehr fermentierte Lebensmittel an Tagen vor besserer Stimmung") inkl. „zu wenig Daten"-Zustand.
- Erfasste fermentierte/präbiotische Aufnahmen fließen über den bestehenden Feedback-Loop genauso live in die relevanten Fuel-Metriken ein wie heutige Aufnahmen — der Darm-Trakt ist genuin funktional, nicht dekorativ.
- Lebensmittel-Suche/-Logging hebt darm-relevante Tags (`fermentiert`, `probiotika`, `ballaststoffe`, `verdauung`) sichtbar hervor.
- Strikt monochrom, vorhandene Pillar-Bausteine; Score-Verhalten bleibt korrekt.

## Out of scope
- Echtes Mikrobiom-Sequencing oder externe Darm-Test-Integrationen.
- Move/Recover-Säulen-Umbauten (Cross-Pillar-Verweis Richtung Mind/Recover ist ok).
- Neue Score-Gewichte; neue Felder dürfen den Score nur über den bestehenden, dokumentierten Fold-in-Pfad beeinflussen, sonst rein informativ.

## Steps
1. **Datenmodell für Darm-Inputs** — `FuelIntake` um einen `fermented`/`prebiotic`-Typ erweitern und im Feedback-Loop (`applyActionsToDay`) sauber verarbeiten; bei Bedarf einen informativen Tages-Kennwert (z. B. Fermentiert-Zähler/Präbiotik-Score) ergänzen, ohne die Score-Engine-Regeln zu verletzen.
2. **Gut-Health-Engine** — Eine deterministische `gutHealthDeepDive`-Engine, die aus Ballaststoffen + fermentiert/präbiotisch eine Abdeckungs-/Statusbewertung erzeugt; auf `micronutrients`/`supplementIntelligence` aufsetzen, nicht duplizieren.
3. **Gut-Brain-Insight** — Deterministische Korrelation der Darm-Inputs mit Mood/kognitiver Leistung über die Historie, inkl. Konfidenz + „zu wenig Daten"-Zustand; als Cross-Pillar-Callout Richtung Mind verlinkbar.
4. **Fuel-Tab-UI** — `GutHealthTracker` in `FuelFeatures` (Track) einfügen (Erfassen + Abdeckung anzeigen), Gut-Brain-Insight rendern und darm-relevante Tags in Suche/Logging hervorheben.
5. **Tests** — Determinismus-Tests für die Engine, korrekter Fold-in der neuen Aufnahmen in die Fuel-Metrik(en), Insight fällt sauber in den „zu wenig Daten"-Zustand, Score-Parität bleibt gewahrt.

## Relevant files
- `artifacts/health-coach/lib/pillarEngines.ts:911-1221`
- `artifacts/health-coach/lib/feedbackLoop.ts:87-103`
- `artifacts/health-coach/lib/data/foods.ts`
- `artifacts/health-coach/lib/data/meals.ts`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `lib/score-engine/src/types.ts`
- `lib/score-engine/src/scoreEngine.ts:265-273`
- `artifacts/health-coach/lib/pillarEngines.test.ts`
