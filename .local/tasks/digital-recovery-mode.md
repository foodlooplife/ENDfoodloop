# Digital Recovery Mode (In-App)

## What & Why
Baue einen **Digital Recovery Mode**, der den Nutzer abends aktiv vor schlechter Regeneration, Social-Media-Overuse und mentaler Überlastung schützt — als In-App-Coach, nicht als systemweiter App-Blocker. Der Modus erkennt Belastung und empfiehlt/aktiviert ein abendliches Recovery-Window.

## Done looks like
- Nutzer kann ein Recovery-Window konfigurieren (z. B. 22:00–06:30) und einen von drei Modi wählen: **Soft** (nur Reminder/Empfehlungen), **Focus** (In-App-Hinweis/Block mit bewusstem Override), **Strict** (Override nur nach einer Reflexionsfrage).
- FoodLoop erkennt deterministisch aus vorhandenen Demo-Daten Belastung (Schlafdefizit, niedrige HRV, hoher Stress, niedriger Recover-Score, spätes Essen, hohe Trainingslast, morgiges Training) und zeigt bei Bedarf eine Empfehlung wie: „Recovery Window aktiv. Dein Nervensystem ist heute belastet. Vermeide Social Media ab 22:00, starte 10 min Atemroutine, bereite Schlaf vor."
- Der Override-Flow fragt im Strict-Modus „Warum möchtest du den Recovery Mode deaktivieren?" mit Optionen (Notfall, Arbeit, soziale Nachricht, nur kurz öffnen, abbrechen) und protokolliert die Entscheidung.
- Eingehaltenes Recovery-Window fließt deterministisch in die Scores ein (Mind/Recover sowie Consistency/Lifestyle, sofern vorhanden) — eingehaltenes Window verbessert, bewusster Override ist neutral, kein „Strafabzug".
- Das Feature wirkt wie ein freiwilliger Health-Coach, nicht wie Kontrolle; Aktivierung ist immer opt-in.

## Out of scope
- **Echtes systemweites App-Blocking** über Apple Screen Time / FamilyControls / DeviceActivity bzw. Android Usage-Access — braucht native Entitlements außerhalb der Standard-Expo-App und ist eine separate native Baustelle. Hier nur In-App-Window, Reminder, Reflexions-Override und Score-Wirkung.
- Echte Push-Notifications außerhalb der App.

## Steps
1. **Belastungs-Erkennung** — Deterministische Funktion, die aus vorhandenen Tages-/Verlaufsmetriken einen „Recovery braucht es heute"-Status + Begründung ableitet.
2. **Konfiguration & Modi** — UI zum Setzen von Zeitfenster und Modus (Soft/Focus/Strict); Persistenz über AsyncStorage im zentralen Context.
3. **Recovery-Window-Erlebnis** — In-App-Hinweis/„Block"-Screen innerhalb des Fensters inkl. Atemroutine-CTA und Schlafvorbereitung; Override-Flow mit Reflexionsfrage im Strict-Modus.
4. **Score-Anbindung** — Eingehaltenes Window deterministisch in die relevanten Scores einspeisen (über den bestehenden Aktions-/Impact-Pfad), transparent gelabelt.
5. **Tests** — Deterministische Tests für Erkennung, Modus-Verhalten und Score-Wirkung.

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/scoreImpact.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/components/ProtocolPlayer.tsx`
