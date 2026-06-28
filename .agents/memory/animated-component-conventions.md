---
name: Animated component & status-toast conventions
description: How FoodLoop animated components honor reduced-motion and how status toasts are fired app-wide.
---

# Animated component conventions (FoodLoop health-coach)

## Reduced motion
Every animated component must call `useReducedMotion()` and, when true, **skip
looping/spring/scaling animation** and snap shared values to a calm static target
(no `withRepeat`, no spring travel; a single short `withTiming` fade is fine).

**Why:** App-Store accessibility expectation; the strictly-calm monochrome identity
must not become busy for motion-sensitive users.

**How to apply:** Guard the driving `useEffect` early: `if (reduce) { value = target; return; }`
and add `reduce` to the dep array. This is wired across ScoreRing, LaunchSequence,
ProtocolPlayer, breathwork, VoiceCaptureBar, QuickLoopSheet, shop/LoopViz, coach
thinking Dot, pillars FeatureSection chevron, ui.tsx Skeleton/EntryView/PulseDot,
viz.tsx, HealthGraphConstellation. Verify the **Metro bundle**, not just tsc — a
reanimated value-position mistake can pass typecheck but break the bundle.

## Status toasts
`components/StatusToast.tsx` exposes a module-level `showToast(opts)` emitter +
a single `<ToastHost/>` mounted once in `app/_layout.tsx`. Fire `showToast` from
context/effects at meaningful events (score-recompute debounced, consent change,
booking, sign-in sync). The toast is dark inky pill, top slide-in, auto-dismiss,
reduced-motion = fade-only, `pointerEvents:none`.

**Why:** One canonical, non-blocking native-style feedback channel instead of
ad-hoc inline banners.

## Unified states
Use `EmptyState` / `ErrorState` (and existing `Skeleton`) from `components/ui.tsx`
for data-dependent screens instead of ad-hoc "Keine …" text. Monochrome only —
ErrorState never uses red.
