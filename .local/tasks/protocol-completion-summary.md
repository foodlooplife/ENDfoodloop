# Abschluss-Zusammenfassung für geführte Protokolle

## What & Why
Der `ProtocolPlayer` (genutzt für Move/Fuel/Mind-Protokolle) schließt beim Abschließen sofort den Modal — ohne jede Bestätigung, was die Session gebracht hat. Der eigenständige Atem-Flow (`app/breathwork.tsx`) hat bereits einen "Geschafft"-Screen, nennt den Score-Effekt aber nur generisch. Beide Flows sollen dem Nutzer nach dem Abschluss klar zeigen: was er gerade gemacht hat und wie es sich konkret auf den heutigen Score auswirkt.

## Done looks like
- Nach dem Abschließen eines `ProtocolPlayer`-Protokolls (Move/Fuel/Mind) sieht der Nutzer einen kurzen Erfolgs-Screen statt eines sofortigen Schließens: Titel/Icon "Geschafft", absolvierte Dauer, und eine klare Aussage, welche Säule und welcher Effekt (z. B. "stärkt deinen Mind-Score heute") dadurch bewegt wird.
- Der bestehende "Geschafft"-Screen in `app/breathwork.tsx` nennt zusätzlich explizit die betroffene Säule/den Effekt (nicht nur generisch "Mind-Score"), konsistent zur neuen ProtocolPlayer-Zusammenfassung.
- Ein Tap auf "Fertig"/Schließen führt danach wie bisher zurück; die Score-Verbuchung selbst (`completeProtocol`) bleibt unverändert.
- Bei `useReducedMotion` bleibt der Abschluss-Screen statisch (kein zusätzlicher Animations-Aufwand).

## Out of scope
- Änderungen an der Score-Berechnung oder an `completeProtocol`/`scoreEngine`
- Neue Metriken oder Effekte, die es heute nicht gibt
- Die Boxatmung-Orbit-Ring-Animation (separater Task)
- Push-Benachrichtigungen oder Reminder nach der Session

## Steps

1. **Abschluss-State im ProtocolPlayer** — Statt `complete()` sofort `onClose()` aufrufen zu lassen, einen kurzen "Geschafft"-Zustand einführen, der Titel, absolvierte Dauer und eine aus dem Protokoll-`effect`/`pillar` abgeleitete, für Menschen lesbare Effekt-Aussage zeigt (analog zu `doneSummary` in `breathworkSession.ts`), bevor der Nutzer aktiv schließt.

2. **Effekt-Text-Helper** — Eine kleine, reine Funktion ergänzen, die aus `Protocol.effect` + `Protocol.pillar` einen kurzen deutschen Satz baut (z. B. "Stärkt deinen Mind-Score heute" / "Zählt zu deinem Move-Score"), wiederverwendbar für ProtocolPlayer und den bestehenden `doneSummary`-Text in `breathworkSession.ts`.

3. **Breathwork-Screen angleichen** — Den bestehenden "Geschafft"-Text in `app/breathwork.tsx` um die konkrete Effekt-Aussage aus Schritt 2 ergänzen, ohne das bestehende Feedback-("Wie fühlst du dich?")-UI zu verändern.

4. **Typecheck & Tests** — `pnpm --filter @workspace/health-coach run typecheck` ausführen; falls vorhanden, bestehende `breathworkSession.test.ts`-Fälle für den neuen Effekt-Text-Helper erweitern.

## Relevant files
- `artifacts/health-coach/components/ProtocolPlayer.tsx`
- `artifacts/health-coach/lib/breathworkSession.ts`
- `artifacts/health-coach/lib/breathworkSession.test.ts`
- `artifacts/health-coach/app/breathwork.tsx:362-410`
- `artifacts/health-coach/lib/types.ts`
