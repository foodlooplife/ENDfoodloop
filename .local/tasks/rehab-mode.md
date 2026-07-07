# Rehab Mode

## What & Why
Baue einen **Rehab Mode** für Nutzer nach Verletzung, OP oder in Physiotherapie. Er dokumentiert den Reha-Verlauf, gibt vorsichtige tägliche Empfehlungen und integriert sich mit Move-/Recover-Score und Connect — ohne medizinische Diagnosen zu stellen.

## Done looks like
- Nutzer kann Rehab Mode aktivieren und einen Fall anlegen (Verletzungs-/OP-Typ wie ACL, Knie-/Hüft-/Schulter-OP, Rücken, Muskel, Return-to-Sport; Verletzungs-/OP-Datum).
- Täglich erfassbar: Schmerzlevel, Schwellung, Beweglichkeit, Kraftsymmetrie; daraus deterministisch abgeleitete Tagesempfehlung (z. B. „Schmerz erhöht + HRV niedrig → heute Mobility statt Belastung").
- Ein Rehab-Screen zeigt: tägliche Übungen, Fortschrittsverlauf (Schmerz/Beweglichkeit über Zeit), Belastungsfreigabe-Status, Überlastungs-Warnungen und ein Return-to-Sport-Protokoll mit Phasen.
- Rehab-Daten beeinflussen deterministisch Move-/Recover-Empfehlungen (reduzierte Intensität bei erhöhtem Schmerz) und verknüpfen mit Connect (Physio/Recovery-Partner) sowie einem Fortschrittsreport zum Export/Teilen (Demo).
- Durchgängig Medizin-sichere Formulierungen: „FoodLoop empfiehlt", „bitte ärztlich abklären", „ersetzt keine medizinische Beratung"; keine Diagnosen.

## Out of scope
- Echter Arzt-/Physio-Datenaustausch oder echte PDF-Generierung (Report bleibt In-App-Demo-Ansicht).
- Verbindliche medizinische Reha-Protokolle (deterministische, vorsichtige Heuristik).

## Steps
1. **Rehab-Datenmodell** — Typen für Fall, tägliche Reha-Einträge (Schmerz/Schwellung/Beweglichkeit/Symmetrie) und Return-to-Sport-Phasen; Persistenz im Context.
2. **Rehab-Engine** — Deterministische tägliche Empfehlung + Überlastungs-Warnung aus Reha-Einträgen kombiniert mit vorhandenen Recover-/Move-Metriken.
3. **Rehab-Screens** — Fall-Setup, täglicher Eintrag, Fortschritts-/Übungs-Ansicht, Return-to-Sport-Status, Report-Ansicht (Demo-Export).
4. **Integration** — Rehab-Status fließt vorsichtig in Move-/Recover-Empfehlungen und verlinkt zu passenden Connect-Partnern; Einstieg über Profile/More.
5. **Tests** — Deterministische Tests für Empfehlungs-/Warn-Logik und Phasen-Übergänge.

## Relevant files
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
