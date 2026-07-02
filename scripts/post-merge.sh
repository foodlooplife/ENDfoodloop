#!/bin/bash
set -euo pipefail

pnpm install --no-frozen-lockfile

# Rebuild the composite lib declarations (tsc --build). The lib dist/ outputs
# are gitignored, so after a merge they can be stale relative to the merged
# sources (e.g. generated api-client types missing a new field). Leaf-package
# typechecks like `pnpm --filter @workspace/health-coach run typecheck` resolve
# @workspace/* via these dist .d.ts files and go red until they are rebuilt.
pnpm run typecheck:libs

# Apply pending schema migrations to the development database using the
# idempotent migration runner (the same runAppMigrations the api-server runs at
# startup). Source of truth for the schema is lib/db/src/runMigrations.ts.
#
# This replaces `drizzle-kit push --force`, which was both INTERACTIVE (it hits
# a TTY rename/schema-conflict prompt that --force does NOT bypass, so it hung
# and timed out in the no-stdin post-merge context) and DANGEROUS (--force
# auto-accepts destructive column/table drops). The migration runner is fully
# non-interactive and additive-only (IF NOT EXISTS), so it is safe to re-run.
pnpm --filter @workspace/db run migrate

# Seed the shop product catalogue (idempotent — ON CONFLICT DO NOTHING).
# Runs after migration so the shop_products table is guaranteed to exist.
pnpm --filter @workspace/scripts run seed-shop-products

# --- GitHub Sync ---
# Pushes the current branch to beneebraun/FOODLOOP26 on GitHub.
# Requires the GITHUB_PAT secret (Classic token, repo + workflow scopes).
# Silently skips if the secret is not set; exits with error on push failure.
if [ -z "${GITHUB_PAT:-}" ]; then
  echo "GITHUB_PAT not set – skipping GitHub sync"
  exit 0
fi

GITHUB_REPO="beneebraun/FOODLOOP26"
BRANCH=$(git symbolic-ref --short HEAD 2>/dev/null || echo "main")

echo "Pushing branch '${BRANCH}' to github.com/${GITHUB_REPO} ..."

# Replit is the source of truth: we push with --force so GitHub always mirrors
# exactly what Replit has. The PAT is passed via a one-shot config override
# so it is never written into .git/config.
if ! git \
    -c "credential.helper=" \
    -c "url.https://x-access-token:${GITHUB_PAT}@github.com/.insteadOf=https://github.com/" \
    push --force https://github.com/${GITHUB_REPO}.git "${BRANCH}:${BRANCH}"; then
  echo "ERROR: GitHub push failed." >&2
  exit 1
fi

echo "GitHub sync complete."
