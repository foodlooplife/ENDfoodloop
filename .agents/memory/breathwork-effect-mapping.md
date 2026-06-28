---
name: Breathwork / mental-action honest effect mapping
description: Which metrics the Mind pillar's breathwork + tracking tools are allowed to move, and why.
---

# Breathwork / mental-action honest effect mapping

Completing a Breathwork session (`completeProtocol({ effect: { breathworkDone: true } })`)
moves **Mind only** — in `scoreEngine.ts`, `breathworkDone` maps the `mind_adherence`
driver from 40 (offen) → 90 (erledigt). It does **not** raise Recover/HRV/sleep.

**Why:** the app's core promise is a genuinely deterministic score derived from real demo
metrics with **no fake integrations**. A single breathing session has no honest, measurable
next-day effect on HRV or sleep architecture in this demo model, so claiming it improves
Recover would be inventing data. The honest carry is adherence → Mind.

**How to apply:** when adding any Mind/Recover tool that "raises your score", wire its
`ActionMetricEffect` to the metric it can honestly influence. Walk-&-talk uses
`steps`/`activeMinutes` (Move). NSDR/journaling use the existing breathwork/adherence
hooks. Do not back-door a Recover bump from a Mind action. Effects carry to history on
day rollover, so they only show up "tomorrow", which is the intended deterministic model.
