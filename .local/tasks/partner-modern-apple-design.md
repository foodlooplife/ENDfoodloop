# FoodLoop Partner: Apple-Style Redesign

## What & Why
The FoodLoop Partner system (artifact `partner-dashboards` — landing, application flow, per-role dashboards, bookings, profile, admin) currently uses a plain shadcn/Tailwind default theme (flat grayscale, default radii, default spacing). The user wants a highly modern, Apple-style visual redesign across the whole Partner system, consistent with FoodLoop's monochrome brand, with the FoodLoop logo used prominently throughout.

## Done looks like
- Landing page, application flow, partner dashboards (gym/physio/runclub), bookings, profile, and admin all share one cohesive, premium visual language: generous whitespace, refined typography scale, soft shadows/blur, subtle motion, rounded-large cards — an "Apple marketing site / Apple product page" feel.
- Navigation header and key screens visibly feature the FoodLoop logo (already available at `${basePath}/logo.svg` and as an attached asset) — not just a small icon in the corner, but a genuine brand presence (e.g. hero sections, empty states, loading states, footer).
- Design stays strictly monochrome (black/white/gray), matching FoodLoop's existing brand rule — no new accent colors introduced.
- Layout, navigation structure, and existing functionality (Clerk auth, routing, data fetching, forms) are unchanged — this is a visual/styling pass, not a feature or IA change.
- App still builds and typechecks cleanly; no visual regressions on mobile widths.

## Out of scope
- Any change to business logic, data models, API contracts, or Clerk auth flow.
- Redesigning the health-coach mobile app or admin-dashboard artifact (this task is `partner-dashboards` only).
- Introducing colored accents or breaking the monochrome brand rule.
- New pages or new functionality — only reworking the look of existing screens.

## Steps
1. **Design system refresh** — Elevate the shared Tailwind theme tokens (spacing, radius, shadows, typography scale, blur) and shared UI primitives (buttons, cards, inputs) toward a premium Apple-style look, still monochrome.
2. **Shell & navigation** — Redesign the header/nav shell (`Layout`) with a more refined, glassy/blurred sticky header and a stronger, more prominent FoodLoop logo treatment.
3. **Landing & application flow** — Restyle the marketing landing page and the multi-step partner application form with large hero typography, generous spacing, and logo placement, without changing form steps or fields.
4. **Dashboards & operational screens** — Restyle the role dashboards (gym/physio/runclub), bookings, and partner profile screens to match the new visual system (cards, charts, tables, empty/loading states).
5. **Admin screen** — Restyle the admin review/moderation screen to match, given its size prioritize consistent reuse of the refreshed shared primitives over one-off styling.
6. **Verification** — Typecheck the artifact, restart its workflow, and screenshot key screens (landing, a dashboard, admin) at desktop and mobile widths to confirm the redesign renders correctly with no regressions.

## Relevant files
- `artifacts/partner-dashboards/src/index.css`
- `artifacts/partner-dashboards/src/components/layout.tsx`
- `artifacts/partner-dashboards/src/components/dashboard-ui.tsx`
- `artifacts/partner-dashboards/src/components/ui/button.tsx`
- `artifacts/partner-dashboards/src/components/ui/card.tsx`
- `artifacts/partner-dashboards/src/pages/landing.tsx`
- `artifacts/partner-dashboards/src/pages/partner-apply.tsx`
- `artifacts/partner-dashboards/src/pages/partner-status.tsx`
- `artifacts/partner-dashboards/src/pages/partner-bookings.tsx`
- `artifacts/partner-dashboards/src/pages/partner-profile.tsx`
- `artifacts/partner-dashboards/src/pages/gym.tsx`
- `artifacts/partner-dashboards/src/pages/physio.tsx`
- `artifacts/partner-dashboards/src/pages/runclub.tsx`
- `artifacts/partner-dashboards/src/pages/admin.tsx`
- `artifacts/partner-dashboards/src/App.tsx`
- `attached_assets/FoodLoop_Logo_ohne_Hintergrund_1782722583440_1783286225063.png`
