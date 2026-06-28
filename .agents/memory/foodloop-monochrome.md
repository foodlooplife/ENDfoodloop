---
name: FoodLoop monochrome identity
description: FoodLoop must stay strictly black & white; where color leaks hide.
---

FoodLoop ships a strictly monochrome (black & white) Apple-style identity. `constants/colors.ts` is the single source of truth and is fully grayscale (a `g1`..`g7` ramp plus neutral surfaces/ink); former hue accents and the four pillar tokens are all remapped to grays.

**Why:** the user requires "always black & white" — hierarchy is carried by shade + weight, never hue.

**How to apply / gotcha:** remapping `colors.ts` is necessary but NOT sufficient. Color also leaks from **data**, not just styles — e.g. `lib/demoData.ts` `investorPipeline` carries its own hex shades that `app/investor.tsx` renders directly. After any palette change, audit non-grayscale hex across `lib/` and screen-local constants, not just `colors.ts`. `shadowColor: "#000"` and white `#FFFFFF` are fine.

**Platform color leak:** native iOS `Alert` action `style: "destructive"` renders the button RED — a hue leak. Use a neutral action (no `style`, or `style: "cancel"`) and carry the "destructive" meaning through wording instead.
