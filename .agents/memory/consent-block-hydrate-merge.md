---
name: Consent block hydrate merge
description: Adding a new consent block to defaultConsents needs a hydrate merge or old persisted state silently drops it.
---

# Adding a new consent block

When you add a new entry to `defaultConsents` (lib/demoData.ts), AsyncStorage
hydration in `FoodLoopContext` previously did `setConsents(p.consents)` verbatim
— which would overwrite the fresh defaults with the OLD persisted array that has
no knowledge of the new block. Result: the new opt-in never appears for any user
who already ran the app.

**Rule:** on hydrate, merge persisted consent blocks over `defaultConsents` by id
(default order wins, persisted `enabled` wins): build a `Map(p.consents by id)`
then `defaultConsents.map((d) => byId.get(d.id) ?? d)`.

**Why:** consent blocks are opt-in privacy state; a newly shipped block must show
up (disabled) even for returning users, and must never resurrect a removed block.

**How to apply:** any time you add/remove a `ConsentBlock`, verify the hydrate
path keeps the new default. The same merge pattern applies to any other
default-list state that gains members over time (sources, etc.).
