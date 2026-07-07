# AI Coach mit Rollen

## What & Why
Erweitere den bestehenden AI Coach um auswählbare **Rollen/Modi** (Performance, Nutrition, Sleep, Rehab, Longevity, Mental, Executive, Beginner, Athlete, Weight Loss) und um eine aktivere, tagesbegleitende Führung. Der Coach soll nicht passiv antworten, sondern abhängig von der Rolle und der Tageszeit proaktiv leiten.

## Done looks like
- Nutzer kann eine Coach-Rolle wählen; der Coach passt Ton, Schwerpunkt und Empfehlungen deterministisch an die Rolle an (z. B. Sleep Coach betont Recover/Schlaf, Performance Coach betont Move/Last).
- Der Coach begleitet über den Tag mit kontextuellen Einstiegen: morgens Tagesplan, vor/nach Training, abends Recovery-Routine, wöchentliches Review — alle aus den vorhandenen Score-/Pillar-/Aktions-Daten abgeleitet.
- Antworten bleiben strukturiert, streamen progressiv, tragen Action-Chips (ask/route) und die bestehende Quick-Reply-Reihe; sie referenzieren die aktive Rolle.
- Die Sicherheits-/Safety-Schicht bleibt aktiv: keine Diagnosen, Medizin-sichere Formulierungen, Red-Flag-Routing — auch in der Rehab-/Longevity-Rolle.
- Der Coach bleibt offline-fähig deterministisch (kein Pflicht-LLM); ein späteres LLM kann über den api-server angedockt werden, ohne die Safety-Schicht zu umgehen.

## Out of scope
- Echte LLM-Anbindung/Backend-Calls (Architektur vorbereiten, aber Demo bleibt deterministisch).
- Rehab-Mode-Datenmodell selbst (separater Task) — der Rehab-Coach nutzt nur, was vorhanden ist.
- Push-Notifications.

## Steps
1. **Rollen-Definition** — Deterministische Rollen-Profile (Schwerpunkt-Pillar, Ton, bevorzugte Empfehlungen, Safety-Schärfung) im Coach-Layer.
2. **Rollen-Auswahl-UI** — Auswahl/Anzeige der aktiven Rolle im Coach-Tab; Persistenz im Context.
3. **Tageszeit-/Kontext-Einstiege** — Coach erzeugt rollen- und kontextabhängige Einstiege (Morgenplan, Pre/Post-Training, Abend-Recovery, Wochen-Review) aus vorhandenen Daten.
4. **Safety-Schicht erweitern** — Sicherstellen, dass alle Rollen die bestehenden Red-Flag-/No-Diagnosis-Regeln einhalten.
5. **Tests** — Deterministische Tests: gleiche Rolle+Inputs → gleiche Antwortstruktur; Safety greift in jeder Rolle.

## Relevant files
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/lib/coach.test.ts`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/recommendations.ts`
