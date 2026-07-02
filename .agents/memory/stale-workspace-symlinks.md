---
name: Stale workspace package symlinks
description: "Cannot find module @workspace/X" in a leaf package can be a missing node_modules symlink, not a bad import
---

A leaf artifact typecheck failing with `TS2307: Cannot find module '@workspace/X'` does **not** always mean a bad import or stale lib declarations. It can mean pnpm never created the `node_modules/@workspace/X` symlink even though `pnpm-lock.yaml` lists the dependency.

**Diagnose:** `ls -la artifacts/<name>/node_modules/@workspace/` — compare which workspace deps are symlinked vs declared in that package's `package.json`. A package declared in package.json but absent from the symlink dir is the culprit.

**Fix:** run `pnpm install` at the repo root to relink. (If it says "Already up to date" but the symlink is still missing, the symlink usually does get created — re-check before assuming a deeper problem.)

**Why:** isolated/parallel environments can carry a node_modules tree that predates a dependency being added to a leaf's package.json. `typecheck:libs` (tsc --build) won't fix this — it builds libs but doesn't create the consumer's symlink.

Also: Metro "Cannot find module 'babel-preset-expo'" (referenced in babel.config.js but undeclared) is NOT fixed by `pnpm install` — the package must be added explicitly to the app's devDependencies. Typecheck passes; only the bundle fails.
