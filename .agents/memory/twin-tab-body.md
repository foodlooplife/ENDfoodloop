---
name: Digital Twin tab — real 3D body on light surface
description: How the /twin tab renders the Digital Twin body (GL 3D hero + 2D fallback) and the blending rule that makes blue read on a white surface.
---

The `/twin` tab hero is a REAL WebGL 3D body (`DigitalTwinBody3D`, expo-gl + three,
baked-from-skinned GLB, data-driven silhouette morph). `DigitalTwinBody` (SVG/PNG)
is now ONLY its graceful fallback (body-only — no cards). The four pillar readouts
live in `components/twin/PillarInfluenceCards.tsx` rendered UNDERNEATH the body.

**Rule — shell blending depends on the surface:** an Additive-blended glow shell
only reads on a DARK stage; on FoodLoop's LIGHT (white) surface it washes out to
nothing. The body MUST use `NormalBlending` with a Fresnel rim where the EDGE is
the saturated/dark blue (`bodyRim`) and the interior is light + translucent — the
saturated rim is what defines the silhouette against white.

**Why:** the twin was originally built for a dark stage (additive glow + starfield).
The durable FoodLoop identity is light + monochrome, so the dark stage was removed;
reusing additive blending on white made the body nearly invisible.

**How to apply:**
- Keep the dark stage / particle starfield / on-body additive glow spheres OUT —
  they belong to the abandoned dark concept. Stage is a light rounded card; GL
  clear color matches the card bg so the canvas blends in.
- HUD chrome (loading / "ziehen zum Drehen" hint) stays strictly monochrome
  (useColors). Only the BODY carries scoped blue/orange.
- Scoped twin blue/orange tokens stay LOCAL to the twin component files
  (`DigitalTwinBody3D.tsx`, `DigitalTwinBody.tsx`, `PillarInfluenceCards.tsx`) —
  never `constants/colors.ts`.
- Don't move the pillar cards back BESIDE the body and don't merge them back into
  the body component (that creates a circular import with the 3D fallback).
