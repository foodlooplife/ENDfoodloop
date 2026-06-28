---
name: Screenshots blocked by LaunchSequence
description: Why app_preview screenshots of FoodLoop often only show the splash logo
---

The `screenshot` tool reloads the page on every call, and FoodLoop mounts `LaunchSequence` (cold-start wordmark over a drifting gradient) once at app root that fades in then self-unmounts. Because each screenshot is a fresh load, it frequently captures only the splash logo, not the target screen.

**Why:** LaunchSequence is a root sibling in `app/_layout.tsx`; a fresh load restarts its fade timer.

**How to apply:** Don't treat a splash-only screenshot as a failure/blank-screen bug. Verify functional changes via `typecheck` + a clean Metro bundle (no errors in workflow logs) instead of relying on screenshots. If a real screenshot is needed, retry after the sequence finishes or accept it may take several attempts.

**Guarding UI render regressions without screenshots:** extract the regression-prone math (chart SVG geometry, section/list visibility) out of the RN component into pure exported helpers in `lib/`, have the component consume them, and unit-test the helpers via the `node --import tsx --test` runner. This catches empty-series, zero-width, and NaN-geometry regressions deterministically without needing a browser/Playwright. Done for the Lab Timeline (`computeChartGeometry` + `buildLabSections` in `lib/labTimeline.ts`).
