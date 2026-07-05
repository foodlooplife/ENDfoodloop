---
name: Native time picker & pnpm workspace-add gotcha
description: Adding @react-native-community/datetimepicker (or similar native modules) to a workspace app package.json in this monorepo.
---

- `installLanguagePackages` (UPM) installs at the workspace **root** and errors with `ERR_PNPM_ADDING_TO_ROOT` for workspace member packages. For an artifact-scoped native dependency, edit that artifact's `package.json` directly (add to `devDependencies` for Expo/RN apps) and run `pnpm install` from the repo root, then `restart_workflow` the Expo workflow.

**Why:** the package-management tool has no per-package/`--filter` target; hand-editing is the only reliable path in this pnpm monorepo for workspace-member deps.

**How to apply:** after `pnpm install`, check the Expo dev server log for a "should be updated for best compatibility" warning listing the exact expected version — repin to that exact version and reinstall if it appears (Expo SDK pins native module versions tightly).

- `@react-native-community/datetimepicker`'s generic (non-.ios/.android) fallback component is a safe no-op (`console.warn` + `return null`) on unsupported platforms like web — importing it unconditionally at module top-level does not crash bundling or runtime on web, but you should still gate *rendering/usage* behind `Platform.OS !== "web"` and keep an Alert/list-based fallback for web, since there's no real web picker UI.
