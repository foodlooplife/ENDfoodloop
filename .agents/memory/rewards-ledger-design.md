---
name: Rewards ledger split (derived earn / persisted redeem)
description: Why FoodLoop rewards earn entries are computed, never stored, and only redemptions persist.
---

# Rewards ledger: earn is derived, redeem is persisted

In FoodLoop's rewards system, the EARN half of the ledger (`computeEarnEntries`)
is a pure function of the central state and is NEVER persisted. Each earn entry
carries a stable idempotency key (per action or per day, e.g.
`earn:meal:<date>`, `earn:workout:<sessionId>`). Only `RewardRedemption[]` is
persisted. Balance = derived-earned − persisted-redeemed.

**Why:** Persisting earned points would let a reload (which recomputes from the
same state) double-award. Deriving earn entries makes earning idempotent by
construction — recompute always yields the identical ledger — and keeps the
points honestly tied to the deterministic demo Health Graph. Redemptions must
persist because they are user decisions that spend the balance and (when they
grant credit) create a wallet entry.

**How to apply:** When adding a new earn rule, give it a stable per-item/per-day
id and add it to `computeEarnEntries`; never store earned points. Redemptions
that grant money go through the existing wallet-credit path (a `credit`
`WalletEntry`, source "Rewards-Einlösung") so the discount is usable in shop
checkout — do not invent a parallel spend path. All metric/score/action rules are
bounded to `EARN_WINDOW_DAYS` so the starting balance stays sane.
