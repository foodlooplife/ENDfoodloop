---
name: Reanimated / React Native animation quirks
description: Non-obvious gotchas when animating in this Expo app (no Skia/Three.js — Reanimated + SVG only).
---

## Staggering looped animations
`transitionDelay` (a web CSS prop) is silently ignored on `Animated.View` in React Native — passing it does nothing. To phase-offset several looping animations (e.g. a typing-dots indicator), start each one's `withRepeat` inside a `setTimeout(..., delay)` and clear the timeout on unmount. Do NOT rely on a `delay` style prop.

## Reduced motion
`useReducedMotion()` from `react-native-reanimated` only tells you the preference at render time. If you start a `withRepeat` loop, also handle the flip: in the effect, when `reduce` is true call `cancelAnimation(sharedValue)` and reset the value, and return `cancelAnimation` as cleanup. Otherwise an already-running loop keeps going if the user enables reduced-motion at runtime.

**Why:** strict reduced-motion compliance + avoiding orphaned loops; surfaced in the HealthGraphConstellation animated stream.

## SVG flow ("data stream") effect
Animate `strokeDashoffset` via `useAnimatedProps` on an `Animated.createAnimatedComponent(Path)` with a sparse `strokeDasharray` (e.g. "2 12"). Offset moving over one dash period = continuous flowing dots along the path. This is the monochrome-safe way to fake a particle stream without Skia. Mirror ScoreRing's AnimatedCircle pattern.
