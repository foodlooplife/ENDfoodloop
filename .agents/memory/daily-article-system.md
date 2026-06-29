---
name: Daily article system
description: Architecture of the AI-generated daily health article feature (articles table, safety filter, generator, routes, app components).
---

## Key decisions

**Route structure**: all articles share `/api/articles/` prefix (public today/archive/single, authed /read+/save, api-key /generate-today, admin /admin/*). Registered at end of routes/index.ts.

**Safety-before-store**: `checkArticleSafety()` runs on every generated article; 2-attempt retry; on failure falls back to seed (never stores unsafe content).

**Seed fallback**: server-side `SEED_ARTICLES_JSON` (3 articles) rotate by `dayOfYear % 3`; app-side `SEED_ARTICLES` in `lib/seedArticles.ts` mirrors same content. App checks `date` field before using AsyncStorage cache.

**Knowledge points**: 10 pts for completing read (90% scroll), 5 pts for correct quiz. Points returned from `/read` endpoint and cached in AsyncStorage for the card to display without a network round-trip.

**Admin route registration**: admin list/CRUD are under `/api/admin/articles*` in `routes/admin.ts` with router-level `requireRole("admin")`. The admin dashboard page hits these with bearer auth.

**Test runner**: api-server tests use `node --import tsx --test` + `node:test` / `node:assert` — NOT vitest (even though the runner command says vitest). Vitest imports will crash under node test runner.

**Why:**
- Safety-before-store protects from diagnostic/liability language leaking to users even when the LLM misbehaves.
- Seed fallback means the app works fully offline and during the initial period before the cron is wired up.
