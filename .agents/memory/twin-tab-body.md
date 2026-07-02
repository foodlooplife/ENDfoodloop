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
"Spielfigur" (toy). Switching to the translucent hologram fixed the material side,
but the toy impression ultimately traced to the MESH (see "Mesh = realism lever"
below). A translucent light-blue Fresnel hologram reads as a
real body-scan and was the explicitly requested "hellblau, realistisch von
aussen" look. (This is the look the project's 2D twin used before — re-applied in 3D.)

**Material (durable):** the body uses a self-lit custom `THREE.ShaderMaterial`
(`makeHologramMaterial`) — NOT a lit `MeshStandardMaterial`. It is `transparent`,
`depthWrite:false`, `side:DoubleSide`; Fresnel brightens the edges + makes the
centre see-through (volumetric look); view-space lambert gives form; a `uScore`
uniform drives glow/density and `uWarn` shifts the edge warm. There are NO
three.js scene lights (the shader self-lights) and tone mapping is `NoToneMapping`.
**Why ShaderMaterial works here:** the GLB is BAKED into a plain static geometry
first (`buildBakedGeometry` handles BOTH a static/un-rigged mesh and a rigged one),
so a custom shader on it is safe (custom shaders on skinned meshes are fragile).
Colors are authored as sRGB `Vector3` 0..1 triplets passed straight
to the shader — ShaderMaterial does NOT auto-apply colorspace/tonemapping
conversion, so authored values render as-is; do not wrap them in `THREE.Color`
(color-management would darken them).

**Mesh = realism lever (durable):** the GLB (`assets/models/twin/body.glb`) is now
a realistic, anatomically proportioned, **STATIC (un-rigged)** human base mesh
(user-provided "FinalBaseMesh", Y-up, standing A-pose, faces +Z, ~24.5k verts).
**Why this matters:** the "Spielfigur"/toy impression came from the MESH (the
faceless stylized X Bot mannequin), NOT the material — no shader fixes a stylized
mannequin. Realistic license-clean human GLBs are hard to source (login-gated or
viral-licensed), so the practical path was the user uploading their own mesh.
`buildBakedGeometry` was generalized to bake static meshes too (skinned path only
runs when `isSkinnedMesh`); shadow radius + camera DISTANCE derive from the mesh
bbox (camera far was raised to a safe constant), so any unit scale frames
correctly. Swapping in another humanoid `.glb` still works.

**Uploaded OBJ/RAR → GLB recipe (durable):** RAR4 won't open in p7zip (no RAR
codec) but `libarchive`'s `bsdtar -xf` extracts it. Convert OBJ→GLB with three's
`OBJLoader` + `GLTFExporter({binary:true})` in a Node script — but Node has global
`Blob` and NOT `FileReader`, so GLTFExporter's binary path throws "FileReader is
not defined" until you shim a minimal `globalThis.FileReader` (readAsArrayBuffer via
`blob.arrayBuffer()`). GLTFExporter DE-INDEXES geometry (~4× larger); run
`mergeVertices` first to re-index (here 3.5MB→0.9MB).

**Scoped color override (twin body only):** the light-blue `COL` tokens live in a
local const inside `DigitalTwinBody3D.tsx` (the 2D fallback keeps its own local
tokens). NEVER add them to `constants/colors.ts`; app chrome (hint/loading) stays
monochrome.

**Metric-driven body (durable):** `morphSilhouette` morphs the SAME base mesh by
the user's measurements — it never swaps meshes. Weight/fat (`fullness`) is spread
across the WHOLE frame (waist, hips, thighs, upper arms, neck), not only the belly,
so weight change reads 1:1 like a real body; `muscleMassKg` (optional, 0 when null)
builds the upper body (shoulders/chest). All factors are `clamp`-bounded so the
figure never turns grotesque. `TwinBodyParams.muscleMassKg` is wired from
`healthProfile.body` in `twin.tsx`. This is VISUALIZATION only — never feeds the score.

**Hand/extremity mitigation (durable):** the base mesh's hands read too thick and
balloon under high `fullness`. The fix is GEOMETRY-ONLY (never touch the shader):
`fullness` width/depth additions are gated by a `coreMask` (≈ `1 - smoothstep` on
distance from the vertical axis) so fullness lands on the torso/core and never
inflates arms/hands; a separate two-pass step computes per-side hand centroids
first, then slims hand-cluster verts toward them. **Why:** any attempt to fix
hands via the material/transparency leaves the silhouette fat — the balloon is a
mesh-width problem. Keep all hand tuning in `morphSilhouette`; shader, scanlines,
transparency and `DoubleSide` stay untouched.

**Loopy sheet keyboard (durable):** the Loopy `TwinCoachBottomSheet` is a fixed
`position:absolute; bottom:0` sheet, so an inner `KeyboardAvoidingView` does NOT
work (the sheet never moves → keyboard covers the composer). Lift the WHOLE sheet
via Reanimated `useAnimatedKeyboard()` in the existing `sheetStyle` transform
(`translateY: ty.value - max(0, keyboard.height - insets.bottom)`).

**ScreenBackground (durable):** `ui.tsx` exports a monochrome `ScreenBackground`
(LinearGradient over `c.surface→c.background→c.surfaceSunken`, absolute-fill,
`pointerEvents="none"`) used behind the Twin screen for the Apple-style "overflowing"
backdrop. Keep it grayscale (palette tokens only) — never introduce a hue here.

**Body-zone hotspot tap (durable):** overlay taps on the 3D body use
`Gesture.Exclusive(tap, pan)` — tap fires on no-drag short press, pan fires on
drag; both coexist cleanly. Zone is derived from `e.y / height` (relY). Keep
`onZoneTap` stable via a ref to avoid stale-closure in the gesture callback.
The tap gesture never changes the body geometry or score.

**Glow-pulse after tracking (durable):** `pulseTrigger` prop increments from the
parent when the user tracks something; the render loop adds a Gauss envelope
`exp(-age²·K)·A` to `uScore` for ~2.5 s. This is VISUALIZATION only —
`uScore` is clamped to 1 so the shader never exceeds its own range; score is
untouched. Guard with reducedMotion check.

**GLView web render-throw needs an error boundary (durable):** on web, expo-gl's
`CanvasWrapper` throws SYNCHRONOUSLY during render when no WebGL context is
available (headless browsers, blocked GPU) — that throw bypasses
`onContextCreate`'s try/catch entirely and crashes the whole `/twin` screen to
the root error overlay. The fix is the `GlErrorBoundary` wrapped around
`<GLView>` inside `DigitalTwinBody3D`: `componentDidCatch` → `cleanupGl()` +
`setFailed(true)` → 2D fallback. No remount loop: once `failed`, the GLView is
never rendered again. Keep the boundary when refactoring the stage markup.

**Invariants:**
- The body only VISUALIZES the score (breathing rate + hologram glow/density via
  `uScore`; warning → warm edge via `uWarn`). It NEVER recomputes the score.
- Keep the GL-lifecycle generation guards (`glGen` + `cleanupGl`) — see
  `today-operating-plan.md`.
- Every animated surface honors `useReducedMotion` (freezes `uTime`/idle spin/breathe).
