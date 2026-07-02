---
name: Feature removal leaves stale numeric/enum references
description: When deleting a feature (e.g. a reward tier, enum value, role), grep for its literal values (not just its name) in tests and docs — they drift silently.
---

Removing a named feature (a reward catalog item, a role/enum value, a partner type) often leaves behind **literal values** that pointed at it — a hardcoded `pointsCost`, a numeric ID, a tier price — in test fixtures or documentation. Grepping only for the feature's *name* misses these; the test still compiles and looks unrelated, but silently asserts against a value that no longer exists (e.g. `REWARD_CATALOG.find(r => r.pointsCost === 3000)!` returning `undefined` after the 3000-cost item was deleted).

**Why:** name-based greps (`corporate`, `insurance`) satisfy the "did I remove all mentions" check, but numeric/positional artifacts of the removed feature aren't found that way — they only surface as runtime test failures or silent `undefined`/`!`-assertion bugs.

**How to apply:** after removing a catalog/enum entry, run the full test suite (not just typecheck) and treat any failing assertion that references a literal value near the removed feature as a likely orphaned reference. Also grep static docs (investor decks, technical appendices) for the feature name — markdown/HTML docs drift independently of code and won't be caught by `tsc` or tests.
