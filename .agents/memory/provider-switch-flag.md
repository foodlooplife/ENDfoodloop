---
name: pendingProviderSwitch lifecycle
description: How the wearable provider-switch "migration gap" flag is set, cleared, and expired
---

# pendingProviderSwitch lifecycle

The flag bridges the migration gap of a provider switch (disconnect → new provider's first real import). It suppresses the transiently low score; the app shows »SYNC LÄUFT« while any connection has it set.

**Rule:** the flag must always have an exit path. Clear-paths: `/connect`, `/import` (only with ≥1 normalized metric), `/sync`, OAuth callback — **and a lazy TTL expiry in `GET /connections`** (`PENDING_PROVIDER_SWITCH_TTL_MS`, scoped per user, keyed on the row's `updatedAt` which is the disconnect time).

**Why:** a user who disconnects their only provider and never connects a new one would otherwise see »SYNC LÄUFT« forever — no route ever cleared the flag.

**How to apply:** any new route that touches health connections and could set or preserve this flag must either clear it on real data arrival or rely on the TTL. Don't make `updatedAt` churn on unrelated updates to pending rows, or the TTL restarts. Expiry is lazy (read-triggered), not a cron — clients only need `GET /connections` to recover.
