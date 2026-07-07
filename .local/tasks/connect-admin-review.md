# FoodLoop Connect — Admin Review Dashboard

## What & Why
Build the internal FoodLoop Admin dashboard for FoodLoop Connect so staff can safely approve verified creators and moderate content. This is the human trust-and-safety gate behind the spec's hard rule that only verified accounts with public posting enabled may post publicly. It lives in the existing admin web app and consumes the Connect backend's admin endpoints via the generated API client.

## Done looks like
- A **Creator Applications** review page lists verification applications with filters by status, showing account type, organization/name, @username, social links, submitted evidence, reason, and topics.
- An admin can open an application and **change its status** (approve / reject / needs more info), add review notes, **grant or revoke verification**, and **toggle public posting rights** — every action persists through the backend and is reflected immediately.
- The dashboard makes it **traceable why an account was approved** (review notes + reviewer + timestamp are visible on each application).
- A **Reports / Moderation queue** lists reported content and accounts with reason and status; an admin can review a report, remove content, suspend an account, restrict public posting, or remove verification.
- A **Verified accounts** view lists currently verified creators with their public-posting state and a quick action to revoke.
- All pages are admin-gated (Clerk `role === "admin"`), fetch live data via typed hooks, show loading/empty/error states, and match the existing admin dashboard's look and navigation.

## Out of scope
- Backend endpoints, schema, and enforcement rules (delivered by the Connect Backend Foundation task; this task only consumes the admin endpoints).
- The mobile Connect experience and the user-facing verification application form (separate task).
- Advanced analytics/BI on creators beyond the review/moderation surfaces above.

## Steps
1. **Applications review page** — Add a Connect creator-applications page with status filters and a detail view exposing all submitted fields and evidence, wired to the admin list/read endpoints.
2. **Review actions** — Implement approve / reject / needs-more-info status changes, review notes, grant/revoke verification, and toggle public posting, each calling the corresponding admin endpoint and updating the view.
3. **Reports & moderation queue** — Add a reported-content/accounts queue with review actions (remove content, suspend account, restrict public posting, remove verification).
4. **Verified accounts view** — Add a list of verified creators with public-posting state and a revoke action.
5. **Navigation & gating** — Register the new pages in the admin router and sidebar, reuse the existing admin role gate, and ensure loading/empty/error states and styling match the existing dashboard.

## Architectural constraints
- Consume only the generated typed API client/hooks; do not hand-write client types.
- Reuse the existing admin authentication/role gate and shadcn/wouter/TanStack Query patterns already in the app.
- Every review action must be reflected by the backend as the source of truth (no client-only state for verification/moderation decisions).

## Relevant files
- `artifacts/admin-dashboard/src/App.tsx`
- `artifacts/admin-dashboard/src/pages/admin.tsx`
- `artifacts/admin-dashboard/src/pages/applications.tsx`
- `artifacts/admin-dashboard/src/pages/moderation.tsx`
- `artifacts/admin-dashboard/src/pages/users.tsx`
- `artifacts/admin-dashboard/src/components/layout.tsx`
