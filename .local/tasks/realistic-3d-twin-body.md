# Realistic Blue 3D Digital Twin Body

## What & Why
The current Digital Twin body looks like a translucent blue hologram/glass mannequin. The user wants it to look like a **real, solid human figure in blue** — with proper 3D lighting, depth, realistic skin-like shading, and a crisp white background — in pure Apple style. Rotation around the Y-axis already works and must be preserved.

## Done looks like
- The 3D body looks like a solid, realistic human figure in blue (not a ghost/hologram) — proper depth, visible muscle/body contours through lighting
- 3-point lighting (warm key light, cool fill, top-down rim) gives the figure professional studio-quality depth
- Background is pure white (`#FFFFFF`) — no grey tint
- A soft drop-shadow circle under the feet grounds the figure
- The figure still rotates 360° around its own axis via drag gesture with inertia
- A gentle idle breathing animation (subtle scale pulse) that respects `useReducedMotion`
- The score-reactive rim intensity still works (brighter = higher score)
- Warning state switches rim to the orange/red accent (already exists)
- The loading and drag-hint badges remain monochrome Apple-style (no change)
- The 2D fallback (`DigitalTwinBody`) still triggers on any GL/model error

## Out of scope
- Replacing the GLB model file itself (Mixamo X Bot stays)
- Adding facial features or hair textures
- Any changes to the twin tab layout, PillarInfluenceCards, or scoring logic
- Dark mode or color theme changes

## Steps
1. **Replace the shell shader with a solid realistic material** — Remove the current translucent `ShaderMaterial` (Fresnel glass). Replace with a custom GLSL shader that uses Lambertian diffuse + Blinn-Phong specular + a subtle Fresnel-only rim highlight on top, all fully opaque (`alpha = 1.0`). The base color is a desaturated-to-medium blue (`#3B7DD8` core, `#1A4FA0` shadow side), making the figure look solid and tangible, not ghostly.

2. **Add a 3-point lighting rig to the Three.js scene** — Add an `AmbientLight` (cool white, low intensity) for base fill, a `DirectionalLight` from upper-left as the key light (warm white, higher intensity), and a `DirectionalLight` from the upper-right as a rim light (cool blue tint, medium intensity). This replaces the current unlit shader and gives the body believable depth and volume.

3. **Switch to a pure white stage and add a ground shadow** — Change `STAGE_CLEAR` and `STAGE_HEX` to `#FFFFFF`. Add a flat `CircleGeometry` plane beneath the figure's feet with a soft radial gradient material (dark center, transparent edge) to simulate a contact shadow — this grounds the figure and prevents it from looking like it's floating.

4. **Refine the camera framing and Apple-style card** — Slightly elevate the camera target (look slightly up from waist) so the full figure is well-framed. Increase border-radius of the stage card to 32px. Make the drag-hint badge appear on load (not just after model ready), styled as an SF-style pill with a rotation icon.

5. **Preserve all existing logic** — Keep `morphSilhouette`, `buildBakedGeometry`, `loadGltf`, the Y-axis pan gesture + inertia, the idle spin, the breathing scale pulse, the score-reactive intensity, the `glGen` generation guard, the disposal/cleanup lifecycle, and the 2D fallback path entirely unchanged.

## Relevant files
- `artifacts/health-coach/components/DigitalTwinBody3D.tsx`
- `artifacts/health-coach/components/DigitalTwinBody.tsx`
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/constants/colors.ts`
