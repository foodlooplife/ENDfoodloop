---
name: partner-dashboards admin dashboard & web auth
description: How the B2B web admin dashboard, Clerk web auth, and its typecheck gotchas are wired in artifacts/partner-dashboards.
---

# Partner-dashboards Admin & Operating Dashboard

The B2B web app (`artifacts/partner-dashboards`) has a role-protected Admin
dashboard at route `/admin` (preview path `/partners`).

## Auth model
- Web uses Clerk `@clerk/react` (cookie/same-origin, no token getter); server uses
  `@clerk/express`. Role is bootstrapped from the `ADMIN_EMAILS` env var via
  `maybePromoteAdmin()` in `artifacts/api-server/src/lib/auth.ts`.
- UI gate is `useGetMe().role === "admin"`, but the real boundary is server-side:
  the whole `/api/admin` router is `router.use(requireAuth, requireRole("admin"))`.
  Never rely on the UI gate alone.
- KPI cohort privacy: `/admin/overview` enforces n>=10 k-anonymity **server-side**
  (`avgScore -> null`, `suppressed: true` when cohort < 10).

## Typecheck gotchas (both cost real time)
- **orval query hooks require an explicit `queryKey` when you pass `query`
  options.** The generated `query` option is the full `UseQueryOptions` (not
  Partial), so `useGetMe({ query: { enabled } })` fails TS2741. Pass
  `queryKey: getGetMeQueryKey()` (exported from `@workspace/api-client-react`).
- **React-19 dual-`@types/react` ref conflict leaks into partner-dashboards.**
  The app itself resolves a single `@types/react@19.2.17`, but the expo app pins
  `19.1.17` (react-native peers) and it leaks via lib project references, so stock
  shadcn components that spread `React.ComponentProps<"svg">` onto a lucide icon
  (e.g. `components/ui/spinner.tsx`) throw the "Two different types … unrelated"
  ref error. Fix is `Omit<React.ComponentProps<"svg">, "ref">`. This is the same
  class as the known mockup-sandbox React-19 conflict — not a backend/lib regression.

**Why:** these two are non-obvious and not discoverable by grepping; both block
`pnpm --filter @workspace/partner-dashboards run typecheck`.
