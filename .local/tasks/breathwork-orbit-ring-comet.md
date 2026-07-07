# Breathwork Orbit-Ring & Kometenkugel

## What & Why
Der Atemrhythmus-Kreis im ProtocolPlayer (Boxatmung, Kohärenz, Wind-Down) bekommt einen leuchtenden blauen Orbit-Ring und eine Kometenkugel, die im exakten Atemrhythmus auf der Ringlinie entlangläuft. Diese blaue Ausnahme folgt dem Digital-Twin-Hologramm-Prinzip — scoped lokale Tokens, nie in `colors.ts`.

## Done looks like
- Der Kreis hat einen dünnen, gleichmäßigen hellblauen Orbit-Ring als Umrandung
- Eine kleine, leuchtend hellblaue Kugel (Ø ~14 px + Glow-Halo) bewegt sich auf der Ringlinie entlang
- Die Kugel läuft einen vollen Kreis pro Atemzyklus (Box: 16 s, Kohärenz: 10 s, 4-7-8: 19 s)
- Hinter der Kugel zieht ein Kometen-Schweif: nah an der Kugel hellblau, weiter weg dunkler/transparenter — ca. 220° Bogen
- Bei `useReducedMotion`: Kugel steht statisch an der aktuellen Phasen-Position, kein Schweif
- Kein Einfluss auf `colors.ts`, keine Änderung an der bestehenden Orb-Skalierungs-Animation

## Out of scope
- HRV-/Ruhepuls-Momentaufnahme (eigener Task)
- Änderungen an `colors.ts` oder globalen Design-Tokens
- Änderung der Orb-Skalierungs-Animation

## Steps

1. **Scoped Blau-Tokens** — Lokale Konstanten direkt in `ProtocolPlayer.tsx` definieren: Orbit-Ring (`rgba(100, 185, 255, 0.28)`), Kugel (`#7ED4FF`), Glow (`rgba(126, 212, 255, 0.4)`), Schweif-Basis. Niemals in `colors.ts`.

2. **Phase-zu-Winkel-Mapping** — Aus dem aktiven `phases`-Array die kumulativen Zeitanteile berechnen. `angleProgress` (0→1 pro Zyklus) als Reanimated Shared Value: pro Phase ein `withTiming` über `phase.secs * 1000` ms (Easing.inOut.quad), verkettete `withSequence`-Schleife mit `withRepeat(-1)`. Phase-Grenzen exakt an die bestehende `cycleAt`-Logik anlehnen.

3. **SVG Orbit-Ring & animierte Kugel** — `react-native-svg` mit Reanimated: `Svg` in der `orbWrap`-View zentriert. Statischer `Circle`-Stroke als Orbit-Ring in Hellblau. Kugel-Position als `useDerivedValue` aus `angleProgress` → cx/cy auf dem Kreisradius. `AnimatedCircle` (via `Animated.createAnimatedComponent(Circle)`) mit `useAnimatedProps` für cx/cy. Glow = größere halbtransparente `AnimatedCircle` dahinter. SVG-Defs-IDs per `useId` instanz-eindeutig halten.

4. **Kometen-Schweif** — N = 24 `AnimatedCircle`-Elemente, je abgeleitet aus `angleProgress`. Für Punkt i: Winkel = Kugelwinkel − (i/N) × 220°; Opacity = `(1 − i/N)^1.6`; Radius = `7 × (1 − i/N × 0.7)`. Alle per `useAnimatedProps` aus demselben `useDerivedValue` abgeleitet.

5. **Reduced-Motion & Pause** — Bei `useReducedMotion`: `angleProgress` einfrieren auf Phasen-Startwert, Schweif ausblenden. Bei `running === false`: `cancelAnimation` ohne Reset. Beim Neustart: nahtlos von aktueller Position weiterlaufen via neuem `withSequence`-Start.

6. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` ausführen und alle Fehler beheben.

## Relevant files
- `artifacts/health-coach/components/ProtocolPlayer.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/components/DigitalTwinBody3D.tsx`
