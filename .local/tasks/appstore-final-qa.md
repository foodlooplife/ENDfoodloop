# Finale App-Store-QA & Demo-Flow

## What & Why
Letzter Schliff vor der Einreichung gegen die Master-Plan-Checkliste (A4/A6): keine toten Buttons, alle Screens hängen zusammen, die App ist in 5 Minuten pitchfertig durchklickbar, Accessibility passt und ein echter iOS-Build läuft. Diese Aufgabe stellt sicher, dass die App tatsächlich „einreichbar perfekt" ist.

## Done looks like
- Jeder sichtbare Button/Link führt zu einer sinnvollen Aktion oder Ansicht — keine toten Elemente, keine kaputten Deep-Links.
- Ein durchgehender 5-Minuten-Demo-Pfad (Onboarding → Today → Score-Detail → Coach → ein Pillar → Connect-Buchung → Privacy) funktioniert flüssig ohne Sackgassen.
- Accessibility-Grundlagen erfüllt: ausreichende Kontraste (monochrom), Labels für interaktive Elemente, lesbare Schriftgrößen, Dynamic-Type-tauglich.
- Voller Typecheck über das Projekt ist grün; ein realer iOS-Production-Build (EAS) wird erfolgreich erzeugt.
- Bekannte Lade-/Fehler-/Leer-Zustände greifen überall (Stichprobe).

## Out of scope
- Neue Features.
- Tatsächliche Store-Einreichung (Apple-Account des Nutzers).

## Steps
1. **Dead-Button-Audit** — Systematisch alle Tabs/Screens durchgehen und jeden Button/Link auf Funktion prüfen; defekte beheben oder klar deaktivieren.
2. **Demo-Flow** — Den 5-Minuten-Pfad end-to-end testen und Stolperstellen/Sackgassen beseitigen.
3. **Accessibility** — Kontraste, Labels, Schriftskalierung (Dynamic Type) prüfen und Lücken schließen.
4. **Build-Verifikation** — Vollen Typecheck ausführen und einen realen iOS-Production-Build (EAS) erzeugen, Fehler beheben.
5. **Abschlussbericht** — Kurze Checkliste, was geprüft wurde und welche externen Schritte (Apple-Account, Store-Texte) noch beim Nutzer liegen.

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/eas.json`
