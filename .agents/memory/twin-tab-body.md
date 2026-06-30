---
name: Digital Twin tab — realistic body image on a dark scan panel
description: How the /twin tab renders the Digital Twin body and why it uses a scoped dark stage despite FoodLoop being light + monochrome.
---

The `/twin` tab hero is now a REALISTIC translucent-blue anatomical human render
shown 1:1 from a user-supplied image (`assets/images/twin/body-real.jpg`),
presented inside a scoped DARK "scan-chamber" panel. `DigitalTwinBody.tsx` is the
active component; `DigitalTwinBody3D.tsx` (WebGL) is kept but INACTIVE (orphaned,
still importing `DigitalTwinBody` as a fallback). The four pillar readouts live in
`components/twin/PillarInfluenceCards.tsx` BELOW the body — never beside/inside it.

**Rule — the body image carries its own dark background, so the stage is dark.**
The translucent figure glows on deep navy; background removal CANNOT cut it out
cleanly (no alpha on dark). So the image is shown as-is, and the panel
`backgroundColor` matches the image's navy corners so there is no visible seam.

**Why:** FoodLoop is strictly light + monochrome, but the user explicitly asked
for THIS body 1:1. The dark navy + blue are the long-standing scoped twin-body
exception — they stay LOCAL to the twin component files and must NEVER reach
`constants/colors.ts`.

**How to apply:**
- The body only VISUALIZES the score (chest core glow = score, feet glow = warning
  only). It never recomputes anything.
- NO front/back mirror flip — the figure has a real face/front; a mirror reads
  wrong. Drag = clamped rotateY tilt (±16°) that springs back via `withTiming`.
- Floor the figure's effective scale at 1.0 per axis (overscan) so the slimmest
  data profile can't reveal the panel under tilt.
- Only ONE image (male) exists; female users see it too until a female render is
  supplied. Gender still feeds proportions only.
- Supersedes the prior GL-3D-on-light-surface concept (additive vs normal blend
  rule) — that approach is no longer the active twin body.
