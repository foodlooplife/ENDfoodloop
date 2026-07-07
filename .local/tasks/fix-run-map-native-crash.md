# Fix Run-Map Native Crash

## What & Why
Starting a run with GPS enabled crashes the app with `TurboModuleRegistry.getEnforcing(...): 'RNMapsAirModule' could not be found`. The live-tracking screen mounts `RunMapView`, whose native variant imports `MapView` from `react-native-maps`. That library's native module isn't compiled into the app binary (it does not run in Expo Go / the current dev build), so rendering it throws an uncaught error and the run screen dies.

This violates the project's existing architecture decision: the rest of FoodLoop deliberately avoids `react-native-maps` (the Connect "In deiner Nähe" map uses static map images for exactly this reason). The run map is the one place that broke the rule.

## Done looks like
- Starting a run with GPS granted no longer crashes — the live screen renders normally.
- While running, the user sees their GPS route drawn live (the breadcrumb trail), in the existing strictly-monochrome dark style, updating as new GPS points arrive.
- The "Karte einblenden / ausblenden" toggle and the "GPS wird gesucht…" / "GPS nicht verfügbar" states all still behave as before.
- The route view works in Expo Go, on a real device, and in the web preview — no native map module required.
- The app no longer depends on `react-native-maps` at all.

## Out of scope
- Adding real map tiles / street basemap under the route (not needed to fix the crash; the route trace alone is the deliverable). If desired later, it would reuse the existing static-map server proxy, not `react-native-maps`.
- Any change to GPS capture, pace/distance math, splits, or the post-run summary.
- Connect map and any other map surfaces (unaffected).

## Steps
1. **Replace the native run-map renderer** — Rewrite `RunMapView.tsx` so it no longer imports or uses `react-native-maps`. Draw the `polylineCoords` breadcrumb trail as a self-scaling route line using `react-native-svg` (already a project dependency): normalize the lat/lon points to fit the view box, render the path on the existing dark monochrome surface. Keep the same component props (`style`, `region`, `polylineCoords`) so `app/run/active.tsx` needs no changes. Preserve the "Warte auf GPS…" empty state when there are too few points.
2. **Align the web variant** — Update `RunMapView.web.tsx` to render the same SVG route trail (instead of the plain "N GPS-Punkte" text) so web and native look consistent. Same props, same monochrome styling.
3. **Remove the dead dependency** — Remove `react-native-maps` from `artifacts/health-coach/package.json` and update the lockfile, so the unused native module is no longer autolinked into device builds (autolinked native modules ship even when unused). Confirm no other file imports `react-native-maps`.
4. **Verify** — Typecheck the app (`pnpm --filter @workspace/health-coach run typecheck`), confirm a clean Metro bundle, and exercise the run flow (start with GPS → live screen renders route → toggle map → finish) to confirm the crash is gone.

## Relevant files
- `artifacts/health-coach/components/RunMapView.tsx`
- `artifacts/health-coach/components/RunMapView.web.tsx`
- `artifacts/health-coach/app/run/active.tsx:441,479-493,661-689`
- `artifacts/health-coach/package.json:85`
- `.agents/memory/google-maps-proxy.md`
