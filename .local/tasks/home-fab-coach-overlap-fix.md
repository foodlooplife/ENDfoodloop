# Home: FAB-Überlappung & Coach-Card tappbar machen

## What & Why
Auf dem Home-Tab überlagert der floatende „+"-FAB-Button die AI-Coach-Card am unteren Scrollende — visuell und als Touch-Blocker. Zusätzlich hat das Feedback-Nudge-Banner denselben `bottom`-Wert wie der FAB (`insets.bottom + 76`), sodass die beiden sich gegenseitig überdecken.

## Done looks like
- Der FAB-Button überlappt die Coach-Card nicht mehr — die Coach-Card ist vollständig tappbar.
- Das Feedback-Nudge-Banner erscheint oberhalb des FAB, nicht dahinter.
- Kein visuelles Clipping oder ungewolltes Überlappen auf verschiedenen Gerätegrößen (inkl. iPhone mit großer Safe Area).

## Out of scope
- Design-Änderungen am FAB oder der Coach-Card selbst.
- Änderungen an anderen Screens als `app/(tabs)/index.tsx`.

## Steps
1. **FAB-Position korrigieren** — Den FAB-Button auf `bottom: insets.bottom + 80` belassen, aber `right: 20` beibehalten. Das ScrollView-`paddingBottom` von `insets.bottom + 140` auf `insets.bottom + 170` erhöhen, sodass die Coach-Card beim vollständigen Scrollen nach unten klar über dem FAB-Bereich endet und Touches ungehindert landen.

2. **Nudge-Banner über FAB positionieren** — Den `bottom`-Wert des `FeedbackNudgeBanner`-Containers von `insets.bottom + 76` auf `insets.bottom + 76 + 60` ändern (d. h. `insets.bottom + 136`), damit Banner und FAB nicht auf derselben Y-Position liegen.

3. **Smoke-Test** — Typecheck bestätigen und prüfen, dass die Coach-Card am Scrollende vollständig über dem FAB sichtbar ist und keine Touch-Blocker existieren.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx:509-514,1033-1054,1654-1667`
