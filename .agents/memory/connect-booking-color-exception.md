---
name: Connect booking color exception
description: The studio-booking (Connect) surfaces are a sanctioned colorful exception to FoodLoop's strict-monochrome rule.
---

# Connect studio-booking is a sanctioned color exception

The FoodLoop Connect studio-booking UI (studios browse, partner detail, partner
card) intentionally uses a colorful sage/teal accent and full-color demo photos —
a deliberate deviation from the app's otherwise strict black/white monochrome rule,
chosen explicitly by the user to match a travel-app reference design.

**Why:** The user explicitly picked the colorful direction for booking over staying
monochrome. Do NOT "correct" these screens back to grayscale thinking it's a rule
violation.

**How to apply:**
- Accent tokens live ONLY in `constants/connectAccent.ts` (sage/sageDeep/chip*). They
  must NEVER be added to `constants/colors.ts`, which stays fully grayscale. This
  mirrors the existing scoped-exception pattern (Digital-Twin hologram blue).
- Partner imagery is resolved by `lib/partnerImages.ts` via string-literal
  `require()` per Metro's static-require rule; mapped by partner id first, then
  category, so live (non-demo) partners still render a fitting photo.
- Photos are temporary stock demo images in `assets/images/partners/`.
