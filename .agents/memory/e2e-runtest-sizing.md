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
