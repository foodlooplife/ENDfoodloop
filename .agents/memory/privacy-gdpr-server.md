---
name: GDPR consent & privacy server design
description: How FoodLoop's server-side consent/privacy-center endpoints are gated, seeded, audited, and how account deletion interacts with cascade FKs.
---

# Server-side consent & Privacy Center (DSGVO)

Consent is stored per-user in the `consents` table, keyed by stable machine
`consentType` (not the app's A–H letters). The canonical catalogue lives in the
api-server consent lib (machine key + A–H block label + required + defaultGranted
+ a single `LEGAL_TEXT_VERSION`). `requireConsent(type)` is the reusable gate
(mount AFTER requireAuth); it 403s `consent_required` when not granted. Other
tasks (health-import, coach, shop) consume the gate — they don't redefine it.

**Seed-on-first-read:** a user has no consent rows until they first read them.
The list endpoint seeds the catalogue defaults (A–E granted, F–H pending) on
first GET so onboarding state persists; non-default opt-ins seed as `pending`
(not `revoked`) so "never decided" is distinct from "explicitly withdrawn". The
gate treats only `granted` as granted, so pending blocks.

**Required consents cannot be revoked** (basic_profile). Revoke endpoint 400s.

**Audit trail caveat — cascade deletes the evidence.** `audit_log` rows have an
onDelete:cascade FK to the user, so deleting the account removes its own audit
history. Therefore the account-deletion endpoint does NOT (and cannot usefully)
write a server-side audit row of the deletion — the cascade would erase it.
Write audit for grant/revoke/export BEFORE the mutation; accept that deletion is
self-erasing. If a durable deletion record is ever required, it must live in a
table NOT referencing the user (out of scope here).

**App integration is dual-source.** `hooks/usePrivacyCenter.ts` returns one
UI-shaped object: server data (generated react-query hooks) when Clerk
`isSignedIn`, else the offline AsyncStorage demo state. Wearable connect is
read-only when signed in (separate health-import task owns linking). Export uses
React Native `Share` (no expo-file-system installed).
