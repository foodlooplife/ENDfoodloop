# Whoop-artige Datenvisualisierung (Today & Score)

## What & Why
Gewählte Design-Richtung: Apple-Ruhe + Whoop-artige Datenvisualisierung, weiterhin **streng monochrom**. Heute ist die Datenvisualisierung primär dezent (Sparklines, Ring). Diese Aufgabe schafft ein wiederverwendbares, monochromes „Whoop-Style"-Visualisierungs-System und wendet es auf die zwei wichtigsten Screens an: Today und Score-Detail. Ziel ist die „beste App ever"-Wirkung aus dem Master-Plan (A2/A4): cinematic, datenintelligent, ruhig, ohne Farbe.

## Done looks like
- Ein wiederverwendbares Set monochromer Datenvisualisierungs-Komponenten existiert (z. B. Recovery-/Score-Bogen mit Bändern, Trend-Streifen mit Baseline-Korridor, Belastungs-/Verlaufskurven, Schlafarchitektur-Balken) — alle in der bestehenden Graustufen-Palette, keine Hues.
- Der Today-Screen zeigt den Score und die Pillar-Lage in einer hochwertigen, Whoop-artigen, aber monochromen Darstellung (klare Zahlen, Baseline-Korridore, ruhige Tiefe).
- Der Score-Detail-Screen nutzt dieselbe Visualisierungssprache für Verlauf (7/30/90), Pillar-Breakdown und Treiber — wirkt wie ein Premium-Dashboard, keine Black Box.
- Alles bleibt deterministisch aus bestehenden Demo-/Score-Daten gespeist; keine erfundenen Metriken, der Score wird nicht verändert.
- Reduced-Motion wird respektiert; 390px-iOS-Layout ist perfekt.

## Out of scope
- Pillar-Detailscreens (eigene Folgeaufgabe).
- Echte 3D/Three.js-Szenen (Native bleibt bei Reanimated/SVG; cinematic Look über Graustufen-Verläufe, Blur, Tiefe).
- Änderungen an der Score-Engine.

## Steps
1. **Visualisierungs-System** — Eine kleine Bibliothek monochromer Whoop-artiger Charts/Indikatoren als wiederverwendbare Komponenten anlegen (Bogen mit Status-Bändern, Trend mit Baseline-Korridor, Belastungs-/Verlaufskurve, Schlaf-/Phasen-Balken), strikt aus der bestehenden Graustufen-Palette.
2. **Today-Screen** — Score-Hero und Pillar-Readout mit der neuen Visualisierungssprache aufwerten, ohne die bestehende „AI Daily Operating Plan"-Logik zu verändern.
3. **Score-Detail** — Verlauf, Pillar-Gewichtung, Treiber und Konfidenz mit demselben System neu darstellen, sodass der Score erklärbar und hochwertig wirkt.
4. **Konsistenz & Motion** — Ruhige Easing-Kurven, count-up, Tiefe/Blur; Reduced-Motion-Fallback prüfen.
5. **Verifizieren** — Typecheck + sauberer Bundle; visuelle Prüfung auf 390px.

## Relevant files
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/components/ScoreTrend.tsx`
- `artifacts/health-coach/components/HealthGraphConstellation.tsx`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/score-detail.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/constants/colors.ts`
