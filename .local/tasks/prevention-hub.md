# Prevention Hub

## What & Why
Baue einen **Prevention Hub**, der Nutzer mit Prävention, Krankenkassen, Arbeitgebern und Versicherungen verbindet — datenschutzkonform (DSGVO-by-Design, opt-in). Für Nutzer beantwortet er: „Welche Gesundheitsangebote passen zu mir und werden eventuell bezuschusst?".

## Done looks like
- Ein Prevention-Hub-Screen (über Profile/More) listet deterministisch zu Score/Pillars passende Angebote: Präventionskurse, erstattungsfähige Angebote, Krankenkassenprogramme, Corporate Benefits, Zusatzversicherungen, Vorsorge-Reminder, Check-up-Empfehlungen, Bonusprogramme.
- Jedes Angebot zeigt: worauf es einzahlt (Pillar/Score), möglichen Zuschuss/Erstattung (Demo), und einen klaren Opt-in-/Einwilligungs-Hinweis, bevor irgendetwas „geteilt" wird.
- Eine Datenschutz-Sektion erklärt verständlich: getrennte medizinische/kommerzielle Datenbereiche, keine Weitergabe individueller Gesundheitsdaten ohne explizite Zustimmung, Opt-in statt Opt-out — konsistent mit dem bestehenden Privacy Center.
- Aggregierte Arbeitgeber-/Versicherungs-Sicht respektiert die bestehende n≥10-Anonymisierungsregel; keine individuellen Daten ohne Zustimmung.
- Empfehlungen sind Medizin-sicher formuliert; nichts wird automatisch geteilt.

## Out of scope
- Echte Kranken­kassen-/Versicherungs-APIs, echte Erstattungs-Abwicklung (alles Demo).
- Partner-/Corporate-B2B-Dashboards selbst (separater Task) — hier nur die Nutzer-Seite + Datenschutz.

## Steps
1. **Angebots-Datenmodell** — Deterministischer Demo-Katalog von Präventions-/Erstattungs-Angeboten mit Pillar-/Trigger-Tags und Zuschuss-Feldern.
2. **Matching** — Deterministische Auswahl/Ranking der Angebote nach Score/schwächster Pillar/Zielen.
3. **Hub-Screen** — Angebotsliste + Detail mit Zuschuss-Hinweis und Opt-in-Einwilligung; Datenschutz-Sektion.
4. **Consent-Integration** — An den bestehenden Consent-/Privacy-Center-Mechanismus andocken; Teilen nur nach explizitem Opt-in; n≥10 respektieren.
5. **Tests** — Deterministische Tests für Matching und für die Consent-Gating-Regel (nichts ohne Opt-in).

## Relevant files
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/corporate.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
