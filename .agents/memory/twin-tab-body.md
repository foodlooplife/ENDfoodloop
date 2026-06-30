---
name: Digital Twin tab — light-blue hologram body on a white stage
description: How the /twin tab renders the Digital Twin body — the GL 3D body is the ACTIVE hero (translucent light-blue hologram, rotatable, white background); the 2D image body is the fallback.
---

The `/twin` tab hero is the GL **3D** body: `components/DigitalTwinBody3D.tsx` is
the ACTIVE component wired into `app/(tabs)/twin.tsx`. The 2D
`DigitalTwinBody.tsx` (static image) is now only the on-error FALLBACK (returned
from inside DigitalTwinBody3D when GL/asset load fails). The four pillar readouts
live in `components/twin/PillarInfluenceCards.tsx` BELOW the body, never inside it.

**Look (durable decision):** a translucent **light-blue anatomical HOLOGRAM** (a
body "from the outside" / medical body-scan) on a pure WHITE stage (Apple style),
rotatable around its own vertical Y axis (Pan gesture + inertia + gentle idle
spin), with a soft radial ground shadow. Because it is a real 3D mesh it reads as
a body from EVERY angle (front / side / back).
**Why:** the user rejected the opaque skin-toned PBR body as looking like a
"Spielfigur" (toy). The toy impression came mostly from the OPAQUE plastic skin
material, not only the mesh. A translucent light-blue Fresnel hologram reads as a
real body-scan and was the explicitly requested "hellblau, realistisch von
aussen" look. (This is the look the project's 2D twin used before — re-applied in 3D.)

**Material (durable):** the body uses a self-lit custom `THREE.ShaderMaterial`
(`makeHologramMaterial`) — NOT a lit `MeshStandardMaterial`. It is `transparent`,
`depthWrite:false`, `side:DoubleSide`; Fresnel brightens the edges + makes the
centre see-through (volumetric look); view-space lambert gives form; a `uScore`
uniform drives glow/density and `uWarn` shifts the edge warm. There are NO
three.js scene lights (the shader self-lights) and tone mapping is `NoToneMapping`.
**Why ShaderMaterial works here:** the skinned GLB is BAKED into a plain static
geometry first, so a custom shader on it is safe (custom shaders on skinned meshes
are fragile). Colors are authored as sRGB `Vector3` 0..1 triplets passed straight
to the shader — ShaderMaterial does NOT auto-apply colorspace/tonemapping
conversion, so authored values render as-is; do not wrap them in `THREE.Color`
(color-management would darken them).

**Realism ceiling (durable):** the GLB (`assets/models/twin/body.glb`) is a
FACELESS Mixamo X Bot mannequin with stylized proportions, so even as a hologram
the silhouette is a generic humanoid, not an anatomically detailed scan. The lever
for more realism is swapping the GLB for a licensed realistic human model — but
that risks the `buildBakedGeometry` / `morphSilhouette` pipeline, which is tuned
to this rig (and realistic human GLBs are hard to source; web-search can't
download media).

**Scoped color override (twin body only):** the light-blue `COL` tokens live in a
local const inside `DigitalTwinBody3D.tsx` (the 2D fallback keeps its own local
tokens). NEVER add them to `constants/colors.ts`; app chrome (hint/loading) stays
monochrome.

**Invariants:**
- The body only VISUALIZES the score (breathing rate + hologram glow/density via
  `uScore`; warning → warm edge via `uWarn`). It NEVER recomputes the score.
- Keep the GL-lifecycle generation guards (`glGen` + `cleanupGl`) — see
  `today-operating-plan.md`.
- Every animated surface honors `useReducedMotion` (freezes `uTime`/idle spin/breathe).
