# Whoop-artige Datenvisualisierung (Pillars)

## What & Why
Erweitert die in der Today/Score-Aufgabe geschaffene monochrome Whoop-artige Visualisierungssprache auf die vier Pillar-Detailscreens (Recover, Move, Fuel, Mind), damit die gesamte App dieselbe hochwertige, datenintelligente und konsistente Darstellung hat — weiterhin streng monochrom.

## Done looks like
- Recover zeigt Schlafarchitektur, HRV/Ruhepuls und Readiness in der neuen Whoop-artigen, monochromen Sprache (Bänder/Korridore statt nur Sparklines).
- Move zeigt Belastung/ACWR, HF-Zonen und Verlauf als klare, ruhige Last-Kurven mit Baseline-Korridor.
- Fuel zeigt Makro-/Mikro- und Timing-Daten in derselben Visualisierungssprache (Soll/Ist als Bänder), ohne Kalorienzähler-Optik.
- Mind zeigt Stimmung/Stress/Fokus/Energie als ruhige 1–5-Verläufe im selben System.
- Alle Visualisierungen nutzen die gemeinsamen Komponenten aus der Today/Score-Aufgabe; konsistent, monochrom, 390px-perfekt, Reduced-Motion-fähig.

## Out of scope
- Neue Pillar-Features oder Engine-Änderungen (nur Visualisierung der bestehenden, deterministischen Daten).
- Today/Score-Detail (bereits in der vorgelagerten Aufgabe).

## Steps
1. **Recover** — Schlafphasen, HRV-Fingerabdruck und Readiness mit dem neuen System darstellen.
2. **Move** — Belastungs-/ACWR-Kurve, HF-Zonen und Verlauf in die neue Sprache überführen.
3. **Fuel** — Makro-/Mikro-Bänder und Timing visuell vereinheitlichen.
4. **Mind** — 1–5-Verläufe (Stimmung/Stress/Fokus/Energie) konsistent darstellen.
5. **Verifizieren** — Typecheck + sauberer Bundle; visuelle Konsistenzprüfung über alle vier Pillars auf 390px.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/constants/colors.ts`
