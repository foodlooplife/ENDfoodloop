---
name: partner-dashboards Apple-style design tokens
description: Monochrome Apple-style visual language for artifacts/partner-dashboards — radius/shadow scale, brand components, where color exceptions do NOT apply.
---

partner-dashboards (FoodLoop Partner) uses a strictly monochrome Apple-style visual language, distinct from the health-coach app's own monochrome rules.

- Design tokens live in `index.css` (radius scale, `shadow-soft`/`shadow-elevated`/`shadow-floating`, glass utilities) and are consumed via updated shadcn primitives (`button.tsx`, `card.tsx`, `input.tsx`).
- `src/components/brand.tsx` exports `LogoMark` (watermarks at opacity ~0.05-0.06, small marks at opacity ~0.5) and `BrandLoading` (branded full-page loader). Use `BrandLoading` only for full-page/blocking loads (auth gates, initial data fetch); keep small inline spinners (autosave dots, button progress, in-tab table loaders) as plain spinners — don't over-apply the brand loader.
- Convention: bump `rounded-xl`→`rounded-2xl` and `shadow-sm`→`shadow-soft` across cards/panels/image frames for the softer Apple feel; dashboard pages (gym/physio/runclub) built purely from `Card`/`dashboard-ui.tsx` primitives inherit this automatically — no per-page edits needed there.

**Why:** partner-dashboards has its own admin/gym/physio/runclub pages plus an apply/onboarding wizard; a consistent token sweep (not per-component redesign) kept the visual pass fast and typecheck-clean.

**How to apply:** any new card/panel/loader in this artifact should reuse these tokens/components rather than introducing new radius/shadow values or ad hoc spinners.
