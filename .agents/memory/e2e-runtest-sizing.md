---
name: E2E runTest sizing & budget
description: How to size Playwright runTest plans for the Expo dev server so they don't time out or exhaust the iteration budget
---

Rules learned during the launch audit:

- **Never run two `runTest` sessions in parallel.** Two Playwright contexts + Expo/Vite dev servers overload the container: pages go blank, the notebook dies ("Notebook not found"), Clerk sign-in throws tool exceptions. Always sequential.
- **Keep each testPlan small (≤ ~7 focused steps).** The notebook hard-times-out at 600s. Onboarding alone costs several minutes on a cold dev server; multi-area plans (pillars + coach + shop + privacy) reliably time out. Split into single-purpose tests.
- **There is a hard budget of ~10 testing iterations per session.** Failed/timed-out runs consume it too. Spend it on the highest-risk flows first (new fixes, money paths), not broad regression sweeps.
- **"Blank page" failures from the tester are usually load-timeout artifacts** (5s goto timeout vs slow Vite cold transforms, or a workflow restart mid-test) — verify with a direct `screenshot` tool call before treating them as app bugs.

**Why:** three long/parallel runs failed for infra reasons while every short sequential run succeeded; the real bug retest passed in one short run.

**How to apply:** when planning E2E verification, list the flows by risk, write one mini-plan per flow, run them one at a time, and pre-verify page rendering with the screenshot tool.

## Recognizing a full runTest infra outage vs. a bad test plan

If `runTest` fails with the exact same "Maximum testing iterations (10) reached" error on a trivial, unrelated plan (e.g. an unauthenticated bare JSON health-check page, no auth/app logic at all), and this repeats across artifact restarts, notebook restarts, and real time gaps, it is a platform-side testing-infrastructure outage — not an app bug, not a bad test plan, not stale Clerk sessions.

**Why:** during one session `runTest` failed identically 8+ times across completely different scenarios (authenticated pages, unauthenticated pages, different artifacts, a bare `/api/healthz` check) over more than 30 minutes, surviving workflow restarts and notebook resets. Meanwhile curl-level checks against the same endpoints succeeded the whole time.

**How to apply:** run one cheap diagnostic plan (bare unauthenticated page, no app logic) to confirm the outage isn't test-plan-specific. If it still fails identically, stop spamming retries — per-call cost matters and identical retries won't self-resolve. Fall back to code review + direct API/curl verification for the remaining scope, clearly flag to the user which parts got live E2E confirmation vs. code+API review only, and let the user decide whether to wait for the harness to recover or accept the partial verification.
