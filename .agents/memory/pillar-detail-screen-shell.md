---
name: Shared premium pillar detail-screen shell
description: Recover/Move/Fuel/Mind detail screens now share one hero-card + underline-tab shell; app/pillar/[key].tsx is a thin dispatcher only.
---

The premium detail-screen pattern first built for Fuel (`FuelDetailScreen.tsx`)
was generalized into two shared files so Recover/Move/Mind could adopt it
without forking Fuel's code:

- `components/pillar/PillarHeroShell.tsx` — generic `PillarHeroCard` (score
  count-up, status text, insight cards), `PillarUnderlineTabBar` (generic over
  a tab-key union), `PillarScreenHeader` (back pill + share), `StaggerIn`,
  `PillarDriverCard`, `PillarTrendChart`. All monochrome, all `useReducedMotion`-gated.
- `components/pillar/PillarSharedParts.tsx` — non-hero helpers shared across
  pillars: `ProtocolCard`, `MetricRow`, `GuidedProtocols`, `LibraryTab`,
  `CollapsibleLibrarySection`, `sparkValue`.

Each pillar now has its own dedicated screen
(`RecoverDetailScreen.tsx`/`MoveDetailScreen.tsx`/`MindDetailScreen.tsx`/`FuelDetailScreen.tsx`)
built from these shared pieces plus that pillar's own `*Features.tsx` content.
`app/pillar/[key].tsx` is now ONLY a thin dispatcher (`switch (pk)` →
`<XDetailScreen tabParam={...} />`) — no shared UI or state lives there anymore.
**Why:** keeps one visual/interaction source of truth; a future 5th pillar (or
redesign) should extend the shell, not copy-paste a whole detail screen.

**Tab IA decision:** dropping the old "Übersicht" tab is now the standard —
the hero card (status + 2 insight cards) replaces it for every pillar.
Recover/Move kept 5 tabs (Plan/Insights/Messen/Bibliothek/Verlauf); Mind kept
its earlier 3-tab consolidation (Track/Einblicke/Verlauf, library folded into
Track via `CollapsibleLibrarySection`) minus Übersicht — do not re-add an
Übersicht tab to any pillar.
