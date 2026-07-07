# Roter Faden durch die App

## What & Why
Die App ist über viele Tasks gewachsen: Kern-Erlebnis (Score → 4 Säulen → Zwilling → Coach) plus zahlreiche Zusatzbereiche (Shop, Community, Rehab, Partner, Corporate, Reisen, Belohnungen, Wallet, Wrapped, Artikel, Challenges ...). Jeder Bereich funktioniert für sich, aber es fehlt ein durchgängiger, klar erkennbarer roter Faden: Nutzer sollen auf jedem Screen sofort verstehen, wie das, was sie gerade sehen, mit ihrem Score und ihren Säulen zusammenhängt und wie sie zurück in ihren Tagesablauf finden. Nichts wird entfernt oder versteckt — es geht um bessere Verknüpfung, Beschriftung und Wegweiser, nicht um Reduktion.

## Done looks like
- Auf jedem Zusatz-Screen (Shop, Community, Rehab, Partner, Corporate, Reisen, Belohnungen, Wallet, Artikel, Challenges, Wrapped) gibt es einen konsistenten, wiedererkennbaren Hinweis, welche Säule/welcher Teil des Scores durch diese Aktion beeinflusst wird (Ausbau des bestehenden Loop-Feedback-Musters aus Shop/Booking auf alle Zusatzbereiche).
- Jeder Screen hat einen klaren, konsistenten Rückweg in den Kern-Pfad (Home/Score/Säule), nicht nur den generischen Zurück-Pfeil.
- Die aktuell versteckten Tabs (Coach, Pillars) sind von überall im Kern-Pfad (Home, Zwilling, Säulen-Detail) über denselben wiederkehrenden Einstiegspunkt erreichbar, nicht nur punktuell.
- Die 6 sichtbaren Tabs sowie die Zusatzbereiche fühlen sich wie Teile einer Geschichte an ("das hier wirkt auf deinen Score, so geht's weiter"), nicht wie 50 unabhängige Screens.
- Bestehende Kernlogik (Score-Engine, Pillar-Engines, Zwilling, Coach) bleibt unverändert — es handelt sich um eine Navigations-/Verknüpfungs-Schicht obendrauf.

## Out of scope
- Entfernen, Zusammenlegen oder Verstecken bestehender Features/Screens.
- Änderungen an der Score-Berechnung, den Pillar-Engines oder der Zwilling-Logik.
- Neue Features oder Inhalte — reine Wegweiser-/Verknüpfungsarbeit an bestehenden Screens.

## Steps
1. **Bestandsaufnahme der Screens** — Alle Nicht-Kern-Screens (Shop, Community, Rehab, Partner, Corporate, Reisen, Belohnungen, Wallet, Artikel, Challenges, Wrapped, Checkout, Booking, Settings) auflisten und jeweils festlegen, welcher Säule/welchem Score-Aspekt sie zugeordnet sind.
2. **Wiederverwendbare "Bezug zum Score"-Komponente** — Eine konsistente, dezente UI-Komponente entwerfen, die auf Zusatz-Screens anzeigt, welche Säule/welcher Score-Teil betroffen ist (Weiterentwicklung des bestehenden PillarLoopSuggestion-Musters aus Shop/Booking, jetzt für alle Zusatzbereiche).
3. **Konsistenter Rückweg** — Einheitliches Navigationsmuster ergänzen, das von jedem Zusatz-Screen klar zurück zu Home/Score/relevanter Säule führt (z. B. sticky Footer-Link oder Header-Bezug), statt nur des Standard-Zurück-Pfeils.
4. **Coach & Pillars überall erreichbar** — Einen einheitlichen, wiederkehrenden Einstiegspunkt zu den versteckten Tabs (Coach, Pillars) in den Kern-Screens (Home, Zwilling, Säulen-Detail, Community, Shop) einbauen, damit der Zugang überall gleich funktioniert.
5. **Durchgängige Story auf Home** — Die Home-Übersicht/den Tagesplan so ergänzen, dass Verweise auf Zusatzbereiche (z. B. "dein nächster Rehab-Termin", "neue Community-Challenge") erkennbar in den Score-Kontext eingebettet sind, statt isoliert zu wirken.
6. **Durchsicht & Konsistenz-Check** — Alle betroffenen Screens durchgehen und sicherstellen, dass Terminologie, Icons und Übergänge einheitlich sind (gleiche Sprache für "wirkt auf Säule X" überall).

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/loop.tsx`
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/(tabs)/shop.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/loopEngine.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
