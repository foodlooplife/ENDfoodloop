# Threat Model

## Project Overview

FoodLoop is a production Expo health application with a separate Express API server, PostgreSQL persistence, Clerk-based authentication, object storage, partner/admin dashboards, payment integrations, and wearable/OAuth integrations. The production deployment is public, and the system processes highly sensitive health, identity, billing, and partner-verification data, so server-side access control and data-isolation guarantees are the highest-risk concerns.

## Assets

- **User accounts and sessions** — Clerk identities, local user records, admin role assignment, and any bearer/session material that gates access to personal features. Compromise enables impersonation and access to health and billing data.
- **Health and behavioral data** — wearable imports, daily summaries, scores, recommendations, privacy exports, and sync snapshots. This is sensitive personal data and should never cross user boundaries or leak through public routes.
- **Partner-application data** — company details, contact information, and uploaded verification documents such as business registrations, certifications, licenses, and medical qualifications. This is sensitive business and identity evidence.
- **Billing and entitlement data** — subscription state, purchases, Stripe/RevenueCat webhook effects, and order history. Tampering could unlock paid features or corrupt financial records.
- **Application secrets and third-party credentials** — database credentials, webhook secrets, wearable token encryption keys, Google API access, and mail/payment integration secrets. Exposure could compromise external services or user-linked accounts.
- **Object storage contents** — both public assets and private uploaded objects. The storage boundary is critical because uploaded files may contain sensitive documents and are reachable through stable application URLs.

## Trust Boundaries

- **Mobile/web clients to API server** — every request from Expo app, dashboards, or browsers crosses an untrusted boundary. The server must authenticate and authorize every sensitive operation; the client cannot be trusted for permissions, pricing, validation, or data visibility.
- **Public to authenticated to admin/partner surfaces** — FoodLoop intentionally exposes some public routes (health checks, partner application, maps/weather/nutrition proxies, article reads, storage upload helpers). These must remain strictly separated from authenticated user data and admin-only operations.
- **API server to PostgreSQL** — the API has broad database access across user, health, billing, partner, and audit tables. Query scoping and route-level authorization must prevent cross-tenant reads and writes.
- **API server to object storage** — the server can mint signed upload URLs and stream stored objects back to clients. Any mistake here can turn private storage into a public file host or leak uploaded documents.
- **API server to external services** — Clerk, Stripe, RevenueCat, Resend/mail, Google Maps, Open Food Facts, USDA, weather providers, and wearable OAuth providers all sit outside the trust boundary. Inbound callbacks must be validated; outbound fetches must constrain attacker influence.
- **Development-only vs production code** — `artifacts/mockup-sandbox` is not production. Production scans should focus on `artifacts/api-server`, deployed dashboards/apps, and shared libraries used by them.

## Scan Anchors

- **Primary production entry point:** `artifacts/api-server/src/app.ts`, `artifacts/api-server/src/routes/index.ts`
- **Highest-risk server areas:** auth/roles (`src/lib/auth.ts`), storage (`src/routes/storage.ts`, `src/lib/objectStorage.ts`), partner workflows (`src/routes/partnerApplications.ts`, `src/routes/partner.ts`), health/privacy flows (`src/routes/healthData.ts`, `src/routes/privacy.ts`, `src/routes/wearableOAuth.ts`)
- **Public surfaces:** `/api/healthz`, `/api/storage/*`, `/api/maps/*`, `/api/weather/*`, `/api/nutrition/*`, `/api/partner/apply`, public Connect/article reads, webhooks, telemetry
- **Authenticated/admin surfaces:** `/api/me/*`, `/api/privacy/*`, `/api/health/*` (except public OAuth callbacks), `/api/shop/*`, `/api/community/*`, `/api/connect/*`, `/api/partner/*`, `/api/admin/*`
- **Usually out of scope unless reachability changes:** `artifacts/mockup-sandbox`, local-only test helpers, development fallbacks guarded by `NODE_ENV !== "production"`

## Threat Categories

### Spoofing

FoodLoop relies on Clerk identity at the API boundary and local just-in-time user provisioning behind `requireAuth`. The server must reject unauthenticated access to all user, partner, and admin data routes; role checks must be enforced server-side, never inferred from client state. Webhook and OAuth callback flows must verify the expected shared secret, signature, or state so external callers cannot impersonate Stripe, RevenueCat, or wearable providers.

### Tampering

Clients submit health imports, sync snapshots, partner applications, bookings, and commerce inputs, but the server must remain the authority for authorization decisions, price calculations, workflow state changes, and stored object ownership. Public upload or callback endpoints must not let attackers overwrite or inject content outside intended flows. Consent and privacy actions must be bound to the authenticated user and must not accept client claims about other users.

### Information Disclosure

The most important guarantee is tenant isolation for health, privacy, billing, partner, and uploaded-document data. Public endpoints must never expose private object storage, raw health data, privacy exports, admin records, or partner verification documents. Logs, telemetry, and error responses must avoid leaking secrets, bearer tokens, or health content. Object storage is especially sensitive because stable application URLs can accidentally bypass database-layer access controls.

### Denial of Service

Because the deployment is public, any intentionally public route can be exercised by anonymous attackers. Public endpoints that trigger storage allocation, email sending, expensive upstream fetches, large request parsing, or repeated database writes need meaningful abuse controls such as rate limits, bounded payloads, and strict validation. Background schedulers and authenticated APIs are lower risk here than unauthenticated upload and intake flows.

### Elevation of Privilege

A normal user must never be able to reach admin-only workflows, read another user's data, or gain broader access by guessing identifiers or storage paths. Partner and admin dashboards need server-side ownership/role checks on every read/write path. The application must also prevent storage-path bypasses, IDORs, and any injection primitive that would let an attacker escape their own record scope or execute operations with the API server's broader privileges.
