# Cinematic Motion & System-Feedback-Politur

## What & Why
Der Master-Plan (A2 Motion-Prinzipien, A4 Akzeptanzkriterien) verlangt ruhige, hochwertige Motion, native-artiges Status-Feedback und durchgängig saubere Zustände. Diese Aufgabe hebt die App auf diese Qualitätslatte: native-artige Status-Toasts, vollständiger Reduced-Motion-Support und einheitliche Lade-/Fehler-/Leer-Zustände auf allen Screens.

## Done looks like
- Wichtige Systemereignisse zeigen ein dezentes, native-artiges Status-Feedback (z. B. „Score neu berechnet", „Einwilligung aktualisiert", „Sync abgeschlossen") — monochrom, ruhig, nicht aufdringlich.
- Reduced-Motion ist überall respektiert: keine 3D-/starke Bewegung, nur dezente Fades, wenn der Nutzer das System so eingestellt hat.
- Jeder datenabhängige Screen hat konsistente Lade- (Skeletons), Fehler- und Leer-Zustände im FoodLoop-Stil — kein nackter Spinner, kein leerer Screen.
- Motion fühlt sich auf iOS flüssig an (ruhiges Easing, kein hektisches Bounce); Tap-Feedback/Haptik konsistent.

## Out of scope
- Inhaltliche/visuelle Neugestaltung der Datencharts (in den Whoop-Viz-Aufgaben abgedeckt).
- Neue Features.

## Steps
1. **Status-Feedback** — Eine wiederverwendbare, monochrome Toast-/Status-Komponente einführen und an den wichtigsten Ereignissen (Score-Recompute, Consent-Änderung, Sync, Buchung) auslösen.
2. **Reduced-Motion-Audit** — Alle animierten Komponenten (Orb, Constellation, Karten, Übergänge) prüfen und sauber auf Fades reduzieren, wenn Reduced-Motion aktiv ist.
3. **Zustände vereinheitlichen** — Lade-/Fehler-/Leer-Zustände über alle datenabhängigen Screens konsistent gestalten (Skeletons + klare Fehlermeldung + sinnvoller Leerzustand).
4. **Motion-Feinschliff** — Easing/Timing/Tap-Feedback vereinheitlichen; ruhige, „teure" Bewegung sicherstellen.
5. **Verifizieren** — Typecheck + sauberer Bundle; Stichprobe mit aktiviertem Reduced-Motion.

## Relevant files
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/components/LaunchSequence.tsx`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/constants/colors.ts`
