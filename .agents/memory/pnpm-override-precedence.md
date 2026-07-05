---
name: pnpm override precedence quirk
description: pnpm-workspace.yaml `overrides` vs root package.json `pnpm.overrides` — which one this repo's resolver actually obeys
---

Both `pnpm-workspace.yaml` (top-level `overrides:`) and root `package.json` (`pnpm.overrides`) exist in this repo and both already contain several override entries (react, esbuild, postcss, uuid, js-yaml, ws, @xmldom/xmldom, etc.) that are duplicated across both files.

When adding a *new* override to force a version bump on a deep transitive dependency (e.g. silencing a security advisory on a package no workspace package depends on directly), adding the entry only to `pnpm-workspace.yaml`'s `overrides:` block did **not** take effect — `pnpm install` kept re-resolving the vulnerable version and even emitted `WARN Could not find preferred package X in lockfile` after a lockfile hand-edit attempt. The fix only worked once the same override was added to root `package.json`'s `"pnpm": { "overrides": { ... } }` field.

**Why:** unclear if this is a pnpm version quirk or a workspace-specific config interaction, but empirically only `package.json`'s `pnpm.overrides` reliably drove resolution for a brand-new entry, even though pre-existing overrides appear duplicated in both files.

**How to apply:** when adding a new pnpm override (e.g. to fix a vulnerable transitive dependency), add it to root `package.json`'s `pnpm.overrides` (the field that's actually respected here). Optionally mirror it into `pnpm-workspace.yaml` for consistency with the existing duplicated entries, but treat `package.json` as the source of truth and verify with `grep` on `pnpm-lock.yaml` after `pnpm install` that the old version is fully gone before trusting the fix.

Also: `pnpm install --force` is very slow/flaky in this container (often gets killed near completion before writing the lockfile). Prefer a plain `pnpm install` after fixing the override — it did a full re-resolution in ~20-30s once the override was in the right file, without needing `--force`. If a background/detached install is needed to survive tool-call timeouts, use `setsid nohup ... < /dev/null > logfile 2>&1 & disown` and poll with `ps`.
