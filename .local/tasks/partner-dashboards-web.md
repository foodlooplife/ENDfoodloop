# Partner Dashboards (B2B Web)

## What & Why
Baue **B2B-Partner-Dashboards** als eigene Web-App (neues Artifact): Gym, Run Club, Corporate, Insurance und Physio/Rehab. Sie zeigen aggregierte, anonymisierte Kennzahlen für Partner — strikt datenschutzkonform, keine individuellen Gesundheitsdaten.

## Done looks like
- Eine neue Web-App (eigenes Artifact, eigener Pfad) bietet auswählbare Partner-Rollen mit je einem Dashboard:
  - **Gym**: aktive Mitglieder, Kursbuchungen, Challenge-Teilnahmen, Retention, Trainingsfrequenz, anonymisierte Fortschritte, Partnerumsatz, Leads.
  - **Run Club**: Teilnehmer, Läufe, Challenge-Fortschritt, Community-Wachstum, lokale Rankings, Event-Buchungen.
  - **Corporate**: aggregierter Stress-/Schlaf-/Recovery-Trend, Burnout-Risiko auf Gruppenebene, Challenge-Teilnahme, Präventionsindikatoren — n≥10-Anonymisierung erzwungen, Datenschutz-Hinweise.
  - **Insurance**: Präventionsnutzung, Teilnahmequoten, anonymisierte Outcome-Daten, Risikotrends, Programm-Adhärenz.
  - **Physio/Rehab**: Patientenfortschritt, Übungsadhärenz, Schmerzverlauf, Beweglichkeit, Return-to-Sport-Status, Warnhinweise, Report-Export (Demo).
- Alle Daten sind deterministische, anonymisierte Demo-Aggregate; Cohorts unter n=10 werden unterdrückt; nirgends individuelle personenbezogene Gesundheitsdaten.
- Das Design ist konsistent premium und strikt monochrom (schwarz-weiß), passend zur FoodLoop-Marke, aber als Web-Dashboard-Layout.
- Klare Datenschutz-/Anonymisierungs-Hinweise auf jedem Dashboard.

## Out of scope
- Echte Authentifizierung/Mandantentrennung, echtes Backend/DB (deterministische Demo-Daten; ein späterer api-server-Anschluss bleibt vorbereitet, ist aber nicht Teil dieses Tasks).
- Schreib-/Verwaltungsfunktionen für Partner (read-only Dashboards).

## Steps
1. **Neues Web-Artifact anlegen** — Über die Artifacts-Skill eine neue Web-App mit eindeutigem slug/previewPath erstellen (nicht in die bestehende Mobile-App mischen).
2. **Demo-Aggregat-Daten** — Deterministische, anonymisierte Aggregat-Datensätze je Partner-Rolle (mit erzwungener n≥10-Regel) als gemeinsame Datenquelle.
3. **Dashboard-Views** — Je Rolle ein Dashboard mit KPI-Grid + monochromen Charts; Rollen-Umschaltung.
4. **Datenschutz-Layer** — Anonymisierungs-/Suppression-Regel zentral durchsetzen und sichtbar kommunizieren.
5. **Verifikation** — Typecheck der neuen Web-App; Artifact dem Nutzer per Preview präsentieren.

## Relevant files
- `artifacts/health-coach/app/corporate.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `.local/skills/artifacts/SKILL.md`
- `.local/skills/pnpm-workspace/SKILL.md`
