---
name: Community RPI & social layer
description: How FoodLoop's Community layer (RPI, leaderboard, challenges, shared flame, Wrapped, moderation) is designed and why.
---

The Community layer (`lib/community.ts` + screens `app/community.tsx`, `app/challenge/[id].tsx`, `app/wrapped.tsx`) is fully deterministic from existing demo data and NEVER touches the Biological Score.

- **RPI (Relative Performance Index)** is FAIR by design: it scores *relative improvement vs. your OWN recent baseline* (recent 7-day score mean vs. the prior 14 days), not absolute level — a beginner improving fast can outrank a plateaued expert. Then a consistency multiplier (1.00–1.30, from `computeConsistency`) amplifies only the part ABOVE the neutral centre (50), and a bounded recovery-aware adjust (±5, from mean subjectiveRecovery) nudges it. **Why:** privacy + fairness; resting/low days must never tank the index, only the trend matters.
- **Leaderboard is opt-in and exposes only relative index + streak** — never absolute scores or any health value. Peer cohort is seeded per name (stable across reloads). Opt-in persists via `leaderboardOptIn`.
- **Challenge progress is personal & live**: `Challenge.progress` stays the static community baseline; the user's bar is driven by day-stamped `challengeCheckins` (idempotent per challenge+date). `challengeTargetDays` parses a leading number from the title (default 7).
- **Shared Flame** = `min(yourStreak, seededBuddyStreak)` on top of `rankBuddies`; deterministic per buddy id.
- **Wrapped** is deterministic (period "year" | "quarter"=last 90 days) and produces a shareable text; uses `Share` API on device, preview-only on web.
- **Moderation is light/client-only**: `reportPost` hides a post locally (`reportedPosts`), plus a static guidelines list + report-reason chips. No backend.

**How to apply:** all new community values derive from `history`/`score`/demo records via seeded mulberry32; add new persisted community state to the same 6 spots in `FoodLoopContext` (state interface, Persisted shape, useState, hydrate, persist payload+deps, reset+resetPersist, return object) and clear it on demo reset.
