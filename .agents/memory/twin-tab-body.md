---
name: Digital Twin tab — realistic 3D body (skin PBR) on a white stage
description: How the /twin tab renders the Digital Twin body — the GL 3D body is now the ACTIVE hero (realistic skin, rotatable, white background); the 2D image body is the fallback.
---

The `/twin` tab hero is the GL **3D** body: `components/DigitalTwinBody3D.tsx` is
the ACTIVE component wired into `app/(tabs)/twin.tsx`. The 2D
`DigitalTwinBody.tsx` (static image) is now only the on-error FALLBACK (returned
from inside DigitalTwinBody3D when GL/asset load fails). The four pillar readouts
live in `components/twin/PillarInfluenceCards.tsx` BELOW the body, never inside it.

**Look:** a realistic, warm skin-toned human on a pure WHITE stage (Apple style),
rotatable around its own vertical Y axis (Pan gesture + inertia + gentle idle
spin), with a soft radial ground shadow. Because it is a real 3D mesh it reads as
a body from EVERY angle (front / side / back) — this is why the 2D image body was
retired as the hero: it could not be turned or seen from the side/back.

**Material/lighting (durable decision):** the body uses a PBR
`MeshStandardMaterial` (warm skin tone, roughness ~0.6, no metalness, faint warm
emissive faking subsurface) lit by a real three.js studio rig (HemisphereLight +
warm key + cool fill + a score-reactive rim DirectionalLight), with sRGB output +
ACES filmic tone mapping. This REPLACED the old solid-BLUE custom ShaderMaterial.
**Why:** the user explicitly asked for a realistic real human body, not a blue
figure; PBR + real lights read as lit skin and let the lights (not shader
uniforms) carry the look.

**Realism ceiling (durable):** the GLB (`assets/models/twin/body.glb`) is a
FACELESS Mixamo X Bot mannequin, so the result is a lit skin-toned anatomical
figure, NOT photoreal with a face/skin texture. The lever for more realism is
swapping the GLB for a licensed realistic human model — but that risks the
`buildBakedGeometry` / `morphSilhouette` pipeline, which is tuned to this rig.

**Scoped color override (twin body only):** skin + rim tokens live in a local
`COL` const inside `DigitalTwinBody3D.tsx` (the 2D fallback keeps its own local
tokens). NEVER add them to `constants/colors.ts`; app chrome (hint/loading) stays
monochrome.

**Invariants:**
- The body only VISUALIZES the score (breathing rate + rim light intensity/color;
  warning → warm rim). It NEVER recomputes the score.
- Keep the GL-lifecycle generation guards (`glGen` + `cleanupGl`) — see
  `today-operating-plan.md`. Lights need no explicit disposal (no GPU buffers).
- Every animated surface honors `useReducedMotion`.
