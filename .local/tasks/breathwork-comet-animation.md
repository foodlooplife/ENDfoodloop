# Breathwork Orbit-Ring, Kometenkugel & HRV-Momentaufnahme

## What & Why
Zwei Erweiterungen für den Breathwork-Screen:

1. **Visuelle Aufwertung:** Der Atemrhythmus-Kreis bekommt einen blauen Orbit-Ring + eine leuchtende hellblaue Kugel, die im Atemrhythmus auf der Ringlinie entlang läuft und einen Kometen-Schweif nach sich zieht. Diese blaue Ausnahme ist identisch zum Digital-Twin-Hologramm-Prinzip — scoped lokale Tokens, nie in `colors.ts`.
2. **HRV-/Ruhepuls-Momentaufnahme:** Nach jeder Atemsession kann der Nutzer optional eine kurze Momentaufnahme (HRV in ms und/oder Ruhepuls in bpm) erfassen. Diese Snapshots werden pro Session gespeichert und über Wochen visualisiert, damit der Effekt der Atemübungen sichtbar wird. Rein beobachtend — der Biological Score bleibt unangetastet (Breathwork bewegt weiterhin nur Mind-Adhärenz, kein Recover-Backdoor).

## Done looks like

### Teil A — Orbit-Ring & Kometenkugel
- Der Kreis hat einen dünnen, gleichmäßigen hellblauen Orbit-Ring als Umrandung (statt schwarzem `borderColor: c.ink`)
- Eine kleine, leuchtend hellblaue Kugel (Ø ~14px + Glow-Halo) bewegt sich auf der Ringlinie entlang
- Die Kugel folgt exakt dem Atemrhythmus — sie läuft einen vollen Kreis pro Atemzyklus
- Hinter der Kugel zieht ein Kometen-Schweif: nah an der Kugel hellblau, weiter weg immer dunkler/transparenter werdend (wie eine Lade-Animation, die nichts mit Laden zu tun hat)
- Der Schweif reicht ca. 200–240° um den Ring zurück
- Bei `useReducedMotion`: Kugel steht statisch an der aktuellen Phasen-Position, kein Schweif
- Beide Pattern funktionieren: Box (16s Zyklus) und 4-7-8 (19s Zyklus)
- Die Animation läuft nur im `stage === "running"` Zustand

### Teil B — HRV-/Ruhepuls-Momentaufnahme
- Im „Geschafft"-Screen (done-Stage) erscheint unter der Gefühls-Abfrage ein optionaler Abschnitt „Momentaufnahme": zwei numerische Eingabefelder (HRV in ms, Ruhepuls in bpm), beide überspringbar
- Eingegebene Werte werden mit der Session-Completion gespeichert und überleben App-Neustarts
- Im Mind-Säulen-Bereich (Einblicke oder Verlauf) zeigt eine neue Karte „Atem-Effekt" die Snapshot-Historie über Wochen: Verlaufskurve der Post-Session-HRV/-Ruhepuls-Werte plus Zusammenfassung (z. B. „Ø HRV nach Atemsessions in den letzten 4 Wochen: +x ms vs. davor")
- Bei weniger als 3 Snapshots zeigt die Karte einen Hinweis, dass mehr Sessions nötig sind
- Der Score wird durch Snapshots nicht verändert (kein Einfluss auf `computeScore` oder DayMetrics)

## Out of scope
- Keine Änderungen an `colors.ts` oder den globalen Design-Tokens
- Keine Änderung an der Orb-Skalierungs-Animation (bleibt wie sie ist)
- Kein automatisches Auslesen von HRV/Puls aus Wearables direkt nach der Session (manuelle Eingabe reicht)
- Kein Einfluss der Snapshots auf den Biological Score oder die Pillar-Engines-Berechnung

## Steps

1. **Scoped Blau-Tokens definieren** — Lokale Konstanten direkt in `breathwork.tsx`: Orbit-Ring-Farbe (`rgba(100, 185, 255, 0.28)`), Kugel-Farbe (`#7ED4FF`), Kugel-Glow (`rgba(126, 212, 255, 0.4)`), Schweif-Basis (`rgba(126, 212, 255, …)`). Niemals in `colors.ts` schreiben — einzige Ausnahme wie im Digital-Twin.

2. **Phase-zu-Winkel-Mapping** — Aus dem aktiven `pattern.phases`-Array die kumulativen Zeitanteile berechnen (Bruchteile des Gesamtzyklus pro Phase). Daraus den Winkelfortschritt der Kugel ableiten: Phase-Start-Fraktion → Phase-End-Fraktion über `phase.seconds * 1000` ms mit `withTiming` (Easing.inOut.ease). `angleProgress` als Reanimated Shared Value (0→1 pro Zyklus, Reset bei neuer Phase am Zyklusanfang).

3. **SVG Orbit-Ring & animierte Kugel** — `react-native-svg` mit `Animated` aus Reanimated verwenden. Die `orbWrap`-View erhält ein `Svg` in der Mitte: einen statischen `Circle`-Stroke als Orbit-Ring in Hellblau. Die Kugel-Position als `useDerivedValue` aus `angleProgress` → x/y-Koordinaten auf dem Ring (Radius = Orbit-Kreis-Radius). `AnimatedCircle` (via `Animated.createAnimatedComponent(Circle)`) mit `useAnimatedProps` für `cx`/`cy`. Kugel-Glow als größere halbtransparente `AnimatedCircle` dahinter.

4. **Kometen-Schweif** — Den Schweif als N=24 SVG-Kreise (`Circle`) platzieren, verteilt über einen Bogen von ~220° hinter der Kugel. Für jede Schweif-Position: Winkel = Kugelwinkel − (i / N) × Schweif-Bogenlänge; Farbe = `rgba(126, 212, 255, opacity)` mit `opacity = (1 − i/N)^1.6` (starkes Abklingen am Ende); Radius = `7 × (1 − i/N × 0.7)`. Alle 24 Positions-Werte als `useDerivedValue` aus `angleProgress` ableiten und via `useAnimatedProps` auf je einen `AnimatedCircle` anwenden.

5. **Reduced-Motion & Pause-Verhalten** — Bei `useReducedMotion`: `angleProgress` per `cancelAnimation` einfrieren und direkt auf den Phasen-Startwert snappen; Schweif weglassen (N=0 oder opacity=0). Wenn `running === false` (Pause): Animation pausieren ohne Reset. Beim Neustart: nahtlos von aktueller Position weiterlaufen.

6. **Snapshot-Datenmodell** — `PillarProtocolCompletion` um ein optionales `snapshot`-Feld erweitern (`{ hrvMs?: number; restingHrBpm?: number }`), analog zum bestehenden optionalen `feeling`-Feld. `completeProtocol` im FoodLoopContext nimmt die Snapshot-Werte entgegen und persistiert sie mit der Completion (AsyncStorage, `Persisted`-Interface prüfen/erweitern falls nötig).

7. **Momentaufnahme-UI im Done-Screen** — In `breathwork.tsx` done-Stage: optionaler Abschnitt „Momentaufnahme (optional)" mit zwei numerischen `TextInput`-Feldern (HRV ms, Ruhepuls bpm) und Plausibilitäts-Clamping (HRV 10–200 ms, Puls 30–120 bpm). Werte fließen beim „Speichern & Schließen" in `completeProtocol`; leere Felder = kein Snapshot. Monochromes Design, konsistent mit den bestehenden Feedback-Reihen.

8. **„Atem-Effekt"-Karte in der Mind-Säule** — Deterministischer Aufbereiter (reine Funktion in `pillarEngines.ts`): sammelt alle Breathwork-Completions mit Snapshot, gruppiert nach Woche, berechnet Wochenmittel und Trend. Neue `FeatureSection` in `MindFeatures.tsx` (Einblicke-Tab): Verlaufskurve via bestehender `MetricCorridor`-Viz + Zusammenfassungstext. Empty-State bei < 3 Snapshots. Kein Zugriff auf `computeScore` — rein visualisierend.

9. **Typecheck & Tests** — `pnpm --filter @workspace/health-coach run typecheck` ausführen. Sicherstellen dass `useId`-basierte SVG-Defs-IDs genutzt werden falls Gradienten für Glow-Effekte eingesetzt werden. Für den neuen Aufbereiter in `pillarEngines.ts` einen deterministischen Regressionstest ergänzen (bestehender `node --import tsx --test`-Runner).

## Relevant files
- `artifacts/health-coach/app/breathwork.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/components/DigitalTwinBody3D.tsx`
- `artifacts/health-coach/lib/types.ts:1522-1532`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/components/pillar/MindFeatures.tsx`
- `artifacts/health-coach/lib/pillarEngines.test.ts`
