---
name: Transactional mail service (api-server)
description: How FoodLoop sends transactional email and the operational facts behind it.
---

# Transactional mail service

The api-server sends transactional email via **Resend**, reached through the
**Replit Resend connector** using `@replit/connectors-sdk` (`connectors.proxy("resend", "/emails", ...)`).
A direct `RESEND_API_KEY` → `https://api.resend.com` path is the fallback for
deploys/testing.

**Operational facts (not in code):**
- The Resend account has ONE verified sending domain: `foodloop.life`. Sends
  must come from an `@foodloop.life` address (default `noreply@foodloop.life`).
  `onboarding@resend.dev` only works for Resend's own demo account, NOT here.
- Resend test recipients: `delivered@resend.dev` / `bounced@resend.dev` /
  `complained@resend.dev` — use these to verify deliverability without mailing a
  real person.
- The connector proxy injects auth automatically; never cache the SDK client
  (tokens rotate). The sandbox can't import the SDK from workspace root — it's a
  dependency of the api-server package only.

**Design rules to keep:**
- Mailer NEVER throws — a failed/absent provider returns `skipped`/`failed`, so
  it can't break the request that triggered it (welcome mail is fired
  best-effort from `requireAuth` JIT provisioning).
- Privacy: concrete health values only go in email when a granted consent row of
  type `email_health_details` exists; otherwise the weekly review degrades to a
  values-free nudge. **Why:** master-prompt §9 — no uncontrolled health data by
  email.
