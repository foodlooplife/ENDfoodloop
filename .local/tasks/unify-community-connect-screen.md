# Ein einheitlicher Community-Screen

## What & Why
„Community" in der Tab-Leiste öffnet `app/(tabs)/discover.tsx` (Feed, Clubs, Events, Partner-Entdecken), während „Connect" bzw. „FoodLoop Community" auf dem Today-Screen und im Glossar zu einer anderen Datei führt, `app/connect.tsx` (Freunde-Feed, Freundschaftsanfragen, Connect-Settings). Nutzer erwarten, dass beide Einstiegspunkte zum selben Ort führen — aktuell landen sie in zwei unterschiedlichen, teils überlappenden Screens. Das verwirrt und wurde bereits einmal zusammengeführt (siehe gemergter Task „Connect & Community zu einem Health-Action-Layer verschmelzen"), ist aber wieder auseinandergedriftet.

## Done looks like
- Es gibt nur noch EINEN Community-Screen, der sowohl von der Tab-Leiste als auch von jedem Today-Screen-Einstiegspunkt (Quick-Loop-Aktion „Connect", Discovery-Grid-Kachel „CONNECT" / „Deine Gesundheits-Community") angesteuert wird.
- Der zusammengeführte Screen vereint die Funktionen beider bisherigen Screens: Für dich / Following / Clubs / Events / Erkunden (aus discover.tsx) UND den freundschaftszentrierten Feed, Freundschaftsanfragen, Freundessuche und Connect-Settings (aus connect.tsx) — z. B. als zusätzliche Scopes/Tabs innerhalb des einen Screens.
- Alle Navigations-Referenzen (Today-Screen, Tab-Leiste, Glossar-Text, Coach-Chip-Deep-Links, sonstige interne Links auf `/connect`) zeigen auf denselben Screen/Route.
- Der überflüssige Screen wird entfernt, keine toten Routen bleiben zurück; Unterseiten wie Freundschaftsanfragen/-suche/-einstellungen bleiben als Unterseiten erreichbar.

## Out of scope
- Visuelles Redesign über das für die Zusammenführung nötige Maß hinaus.
- Änderungen an der Feed-Ranking-Logik selbst — bestehende Ranking-Funktion unverändert weiterverwenden.
- Das Buchungspartner-System (Partner-Panel/Explore-Verlinkung) — nur der Einstiegspunkt wird konsolidiert, die Buchungslogik bleibt unangetastet.

## Steps
1. **Feature-Audit** — Beide Screens und ihre Hooks/Komponenten auflisten, gemeinsame Scopes definieren (z. B. Für dich / Following / Freunde / Clubs / Events / Erkunden), sicherstellen dass keine Funktion verloren geht.
2. **Zusammenführen** — `discover.tsx` (Tab-Ziel) als kanonischen Community-Screen erweitern und die Freunde-Feed-Funktionalität, Freundschaftsanfragen-/Freundessuche-/Connect-Settings-Einstiege aus `connect.tsx` als zusätzliche Scopes bzw. Aktionen integrieren.
3. **Navigation vereinheitlichen** — Alle Stellen, die aktuell auf `/connect` verweisen (Today-Screen Quick-Loop-Aktion, Discovery-Grid, Glossar-Text, Coach-Chip-Deep-Links, CoreNavBar o. Ä.), auf den einen zusammengeführten Screen umbiegen.
4. **Aufräumen** — `connect.tsx` als eigenständigen Screen entfernen; `connect-requests.tsx`, `connect-friends.tsx`, `connect-settings.tsx` als Unterseiten des zusammengeführten Screens behalten.
5. **Verifizieren** — Per Typecheck und Bundle-Build sicherstellen, dass keine kaputten Routen-Referenzen übrig bleiben (Screenshots dieser Tabs sind wegen der LaunchSequence auf Web-Reloads unzuverlässig — nicht als Verifikationsmethode nutzen).

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/connect.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/lib/glossary.ts`
- `artifacts/health-coach/components/CoreNavBar.tsx`
- `artifacts/health-coach/app/connect-requests.tsx`
- `artifacts/health-coach/app/connect-friends.tsx`
- `artifacts/health-coach/app/connect-settings.tsx`
