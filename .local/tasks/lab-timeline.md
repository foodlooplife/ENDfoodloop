# FoodLoop Lab Timeline

## What & Why
Baue eine visuelle **Health Timeline**, die die langfristige Entwicklung der wichtigsten Gesundheits-Kennzahlen zeigt und so Fortschritt sichtbar und motivierend macht. Sie nutzt die vorhandene 90-Tage-Demo-„Health Graph" plus deterministisch abgeleitete Lab-/Body-Werte.

## Done looks like
- Ein Lab-Timeline-Screen (erreichbar über Profile/More) zeigt zeitliche Verläufe für: HRV, Schlaf, Stress, Ruhepuls, Trainingsfortschritt, Recovery-Verlauf, Gewicht/Körperzusammensetzung sowie deterministisch abgeleitete Lab-Werte (z. B. Vitamin D, Cholesterin, Glukose, Entzündungsindikator, Biological Age) — alle als monochrome SVG-Charts.
- Oben steht eine Fortschritts-Zusammenfassung im Stil „Seit [Startmonat]: Viszeralfett −12 %, HRV +9 %, Schlaf +38 min, Biological Age −1,4 Jahre.", deterministisch aus den Serien berechnet.
- Nutzer kann pro Kennzahl den Zeitraum (z. B. 30/90 Tage) wählen; jede Kennzahl zeigt Min/Ø/Max bzw. Trend.
- Alle Lab-/Body-Werte sind klar als deterministische Demo-Daten gekennzeichnet; Medizin-sichere Formulierungen, keine Diagnosen.
- Die Timeline ist visuell hochwertig und konsistent mit dem bestehenden monochromen Design-System.

## Out of scope
- Echte Lab-Partner-/Wearable-APIs, manueller Werte-Import.
- Biological-Age-Algorithmus mit medizinischem Anspruch (bleibt deterministische Demo-Heuristik).

## Steps
1. **Datenfundament** — Deterministische Lab-/Body-Serien (mulberry32-seeded) zur bestehenden Demo-Historie ergänzen bzw. aus vorhandenen Metriken ableiten; Typen definieren.
2. **Trend-Aggregation** — Wiederverwendbare Funktionen für Δ-Berechnung und Min/Ø/Max pro Kennzahl über wählbare Zeiträume.
3. **Timeline-Screen** — Zusammenfassungs-Header + scrollbare Liste monochromer Verlaufs-Charts mit Zeitraum-Umschaltung.
4. **Navigation** — Einstieg über Profile/More verlinken.
5. **Tests** — Deterministische Tests für die Serien-Generierung und Δ-/Aggregations-Berechnungen.

## Relevant files
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/components/ScoreTrend.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/constants/colors.ts`
