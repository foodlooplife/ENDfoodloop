#!/bin/bash
set -euo pipefail

pnpm install --frozen-lockfile

# Apply any schema changes to the development database using push-force, which
# skips the interactive TTY confirmation prompt that plain "push" requires.
# Fail loudly if the push fails so schema drift is caught immediately.
pnpm --filter db push-force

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
