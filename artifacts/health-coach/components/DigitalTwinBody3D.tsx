// FoodLoop — Digital Twin Body 3D (real WebGL body).
//
// A real, finger-rotatable, light-blue anatomical HOLOGRAM of a human body
// rendered with expo-gl + three from a realistic, anatomically proportioned human
// base mesh (see assets/models/twin/LICENSE.md). Because it is a genuine 3D mesh
// it looks like
// a body from EVERY angle (front, side, back) — not a flat 2D silhouette. It
// rotates IN PLACE around its own vertical Y axis (the camera never moves) and
// its SILHOUETTE adapts to the user's body data (height / weight / body-fat /
// sex), so the twin actually reflects the person it belongs to.
//
// It only VISUALIZES the Biological Score — it NEVER recomputes the score (that
// stays in lib/scoreEngine via the context). The four pillar readouts live in
// <PillarInfluenceCards> BELOW the body, not on the anatomy.
//
// LIGHT SURFACE: the figure sits on a crisp white card (no dark stage). The body
// uses a self-lit light-blue HOLOGRAM shader — Fresnel edge glow + view-space
// form shading + a see-through centre, so it reads as a translucent body-scan
// (a real body "from the outside") rather than a plastic toy. Background #FFFFFF.
//
// HOW IT WORKS (robustness):
//  - The GLB is a realistic STATIC (un-rigged) human mesh, baked into a plain
//    static geometry in its authored standing pose. (The baker also accepts a
//    rigged glTF: if one ships an "idle"/animation clip it poses the skeleton
//    and bakes the skinned vertices via SkinnedMesh.applyBoneTransform.) From
//    there it's an ordinary mesh: full control over the shell shader + morph.
//  - Body data → a parametric vertex morph (sex shoulder/hip taper + body-fat
//    belly/waist) plus a group scale (height = overall size, BMI = girth).
//
// SCOPED COLOR OVERRIDE: the light-blue hologram is approved for THIS twin body
// only — every color token lives locally in this file and constants/colors.ts is
// never touched. The HUD chrome (hint/loading) stays monochrome.
//
// Graceful fallback: on any asset / GL / parse error it renders the existing
// <DigitalTwinBody> (the SVG/PNG twin) with the same props, so the screen never
// breaks. Reduced-motion snaps all ambient motion static.

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import {
  EncodingType,
  readAsStringAsync,
} from "expo-file-system/legacy";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { Renderer } from "expo-three";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import * as THREE from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { FACE_MESH_STORAGE_KEY } from "@/app/face-scan";
import { DigitalTwinBody, type TwinBodyParams } from "@/components/DigitalTwinBody";
import { useColors } from "@/hooks/useColors";
import type { FaceMeshData } from "@/modules/ARFaceScan";

export type { TwinBodyParams };

// GLView on web (CanvasWrapper) can throw synchronously during render when no
// WebGL context is available (e.g. headless browsers, blocked GPU). That throw
// bypasses onContextCreate's try/catch entirely, so it must be caught by a
// boundary — otherwise the whole screen crashes to the root error overlay.
class GlErrorBoundary extends React.Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err: unknown) {
    console.warn("[DigitalTwinBody3D] GLView render failed, falling back:", err);
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

// Realistic neutral human base mesh (static, un-rigged) — see
// assets/models/twin/LICENSE.md.
const MODEL = require("../assets/models/twin/body.glb");

export interface DigitalTwinBody3DProps {
  score: number;
  warning: boolean;
  /** User body data — drives the silhouette. */
  body?: TwinBodyParams;
  /** Stage height (px). */
  height?: number;
  /**
   * Increment this value to trigger a brief hologram glow-pulse (e.g. after
   * the user tracks something). Geometry-only feedback — score is not touched.
   * Ignored when reducedMotion is active.
   */
  pulseTrigger?: number;
  /**
   * Called when the user taps a body region (no drag). Receives a zone key:
   * "head" | "chest" | "torso" | "hips" | "legs"
   */
  onZoneTap?: (zone: string) => void;
  /**
   * Increment to force the GLView to rebuild its context and re-load the face
   * mesh from AsyncStorage. Increment this after a successful face scan capture
   * or after the user resets their face scan.
   */
  faceMeshVersion?: number;
}

// ──────────────────────────────────────────────────────────────────────────
// Face mesh helpers
// ──────────────────────────────────────────────────────────────────────────

/**
 * Load the saved face mesh from AsyncStorage. Returns null if none stored.
 * Never throws.
 */
async function loadStoredFaceMesh(): Promise<FaceMeshData | null> {
  try {
    const raw = await AsyncStorage.getItem(FACE_MESH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FaceMeshData;
  } catch {
    return null;
  }
}

/**
 * Build a THREE.BufferGeometry from a stored ARKit face mesh.
 *
 * ARKit delivers vertices in camera/face-local space with the origin at the
 * face's centroid, Y-up, Z-forward (toward camera). The face is roughly
 * 0.12–0.16 m wide. We need to:
 *   1. Flip Z so the face looks "inward" (nose toward the body's front).
 *   2. Scale the metric ARKit coords into body-model units (~1.75 m body → 1 unit).
 *   3. Offset to the head anchor on the body (top ~88 % of body height).
 *
 * The body bounding box is passed in so we can compute the head Y offset.
 */
function buildFaceGeometry(
  mesh: FaceMeshData,
  bodyBB: THREE.Box3,
): THREE.BufferGeometry {
  const { vertices, indices, uvs } = mesh;
  const count = Math.floor(vertices.length / 3);

  const bodyH = bodyBB.max.y - bodyBB.min.y;
  // Head centre sits at ~88 % up the body height.
  const headY = bodyBB.min.y + bodyH * 0.88;

  // ARKit face: ~0.12–0.16 m across. Body model: ~1.75 height in world units.
  // Scale so the face fits naturally on the head (~10 % of body height).
  const faceWidthArKit = 0.15; // metres, typical ARKit face width
  const desiredHeadWidthWorld = bodyH * 0.095;
  const scale = desiredHeadWidthWorld / faceWidthArKit;

  const posArr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    posArr[i * 3 + 0] = vertices[i * 3 + 0] * scale;          // X stays
    posArr[i * 3 + 1] = vertices[i * 3 + 1] * scale + headY;  // Y offset to head
    posArr[i * 3 + 2] = -vertices[i * 3 + 2] * scale;         // flip Z → face forward
  }

  const uvArr = new Float32Array(uvs.length);
  for (let i = 0; i < uvs.length; i++) uvArr[i] = uvs[i];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
  geo.computeVertexNormals();
  return geo;
}

// ── Local, twin-only palette (scoped override — NOT in constants/colors.ts) ──
// Light-blue anatomical HOLOGRAM. The user asked for a realistic body "from the
// outside" in light blue; a translucent blue scan (not opaque skin) is the look.
// These are sRGB 0..1 triplets fed straight to the shader (no color-management
// round-trip), so what is authored here is what renders on the white stage. This
// is the sanctioned twin-only color exception and stays LOCAL to this file.
const COL = {
  core: [0.749, 0.878, 1.0] as const,     // #BFE0FF  light hologram blue (lit)
  edge: [0.914, 0.965, 1.0] as const,     // #E9F6FF  bright cyan-white rim glow
  deep: [0.32, 0.53, 0.78] as const,      // #5288C7  shaded form blue (depth)
  warnEdge: [1.0, 0.831, 0.643] as const, // #FFD4A4  warm rim on overload
};
// Pure white stage — the GL canvas blends seamlessly into the surrounding card.
const STAGE_HEX = "#FFFFFF";
const STAGE_CLEAR = 0xffffff;

// ──────────────────────────────────────────────────────────────────────────
// Pure helpers (loading, baking, the data-driven silhouette morph)
// ──────────────────────────────────────────────────────────────────────────

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const mapClamp = (
  v: number,
  inLo: number,
  inHi: number,
  outLo: number,
  outHi: number,
) => {
  const t = clamp((v - inLo) / (inHi - inLo), 0, 1);
  return outLo + (outHi - outLo) * t;
};
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) lookup[chars.charCodeAt(i)] = i;
  let len = b64.length;
  while (len > 0 && b64[len - 1] === "=") len--;
  const bytes = new Uint8Array((len * 3) >> 2);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const e0 = lookup[b64.charCodeAt(i)];
    const e1 = lookup[b64.charCodeAt(i + 1)];
    const e2 = lookup[b64.charCodeAt(i + 2)];
    const e3 = lookup[b64.charCodeAt(i + 3)];
    bytes[p++] = (e0 << 2) | (e1 >> 4);
    if (i + 2 < len) bytes[p++] = ((e1 & 15) << 4) | (e2 >> 2);
    if (i + 3 < len) bytes[p++] = ((e2 & 3) << 6) | e3;
  }
  return bytes.buffer;
}

async function loadGltf(): Promise<GLTF> {
  const asset = Asset.fromModule(MODEL);
  if (!asset.downloaded) await asset.downloadAsync();
  const loader = new GLTFLoader();

  if (Platform.OS === "web") {
    return await loader.loadAsync(asset.uri);
  }

  const uri = asset.localUri ?? asset.uri;
  let ab: ArrayBuffer;
  try {
    const bytes = await new File(uri).bytes();
    ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
  } catch {
    const b64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
    ab = base64ToArrayBuffer(b64);
  }
  return await new Promise<GLTF>((resolve, reject) =>
    loader.parse(ab, "", resolve, reject),
  );
}

// Bake the body into ONE plain static geometry in world space. Works for a
// static (un-rigged) mesh — baked as-is in its authored standing pose — and for
// a rigged glTF: if it ships an idle/animation clip we settle the skeleton into
// it and bake the skinned vertices via SkinnedMesh.applyBoneTransform.
function buildBakedGeometry(gltf: GLTF): THREE.BufferGeometry {
  const root = gltf.scene;

  // Pose: settle a couple of seconds into the bundled idle clip so the arms
  // hang naturally at the sides (falls back to bind/T-pose if no clip).
  const clip =
    gltf.animations.find((a) => /idle/i.test(a.name)) ?? gltf.animations[0];
  if (clip) {
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    mixer.update(2.0);
  }
  root.updateMatrixWorld(true);

  const baked: THREE.BufferGeometry[] = [];
  const v = new THREE.Vector3();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & {
      isMesh?: boolean;
      isSkinnedMesh?: boolean;
    };
    if (!mesh.isMesh) return;
    const skinned = mesh.isSkinnedMesh === true;
    const src = mesh.geometry;
    const pos = src.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const out = new Float32Array(pos.count * 3);
    mesh.updateMatrixWorld(true);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (skinned) (mesh as THREE.SkinnedMesh).applyBoneTransform(i, v); // skin → mesh-local
      v.applyMatrix4(mesh.matrixWorld); // → world
      out[i * 3] = v.x;
      out[i * 3 + 1] = v.y;
      out[i * 3 + 2] = v.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(out, 3));
    if (src.index) g.setIndex(src.index.clone());
    baked.push(g);
  });

  if (baked.length === 0) throw new Error("no renderable mesh in model");
  const merged =
    baked.length === 1 ? baked[0] : mergeGeometries(baked, false);
  if (!merged) throw new Error("geometry merge failed");

  // Re-orient the world-baked body so it stands upright, faces +Z, and is
  // centred on the origin (so it rotates in place around its own Y axis).
  merged.computeBoundingBox();
  const bb = merged.boundingBox!;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cy = (bb.min.y + bb.max.y) / 2;
  const cz = (bb.min.z + bb.max.z) / 2;
  merged.translate(-cx, -cy, -cz);
  return merged;
}

// Data-driven silhouette: a parametric vertex morph that makes the twin read 1:1
// like the user's real body. Weight does not sit only on the belly — like a real
// body it is spread across the WHOLE frame (waist, hips, thighs, upper arms, neck/
// face) so gaining or losing weight visibly changes the entire figure. Lean mass
// (muscleMassKg) instead builds the upper body (shoulders/chest/arms). Sex tapers
// shoulder-vs-hip. Everything is bounded so the body always stays believable.
// The base mesh itself is never swapped — only its proportions move with the data.
// Returns the per-axis scale the caller applies to the whole group for framing.
function morphSilhouette(geo: THREE.BufferGeometry, body?: TwinBodyParams) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const minY = bb.min.y;
  const h = Math.max(1e-4, bb.max.y - bb.min.y);
  const halfW = Math.max(1e-4, (bb.max.x - bb.min.x) / 2);

  const heightCm = body?.heightCm ?? 172;
  const weightKg = body?.weightKg ?? 70;
  const bodyFat = body?.bodyFatPct ?? 22;
  const muscleKg = body?.muscleMassKg ?? 0;
  const gender = body?.gender ?? "keine_angabe";

  const bmi = weightKg / Math.pow(Math.max(120, heightCm) / 100, 2);
  const fatN = clamp((bodyFat - 12) / 23, 0, 1); // 12% → 0, 35% → 1
  const bmiN = clamp((bmi - 21) / 11, 0, 1); // 21 → 0, 32 → 1
  // Whole-body adiposity: the higher of measured fat % and BMI drives fullness.
  const fullness = Math.max(fatN, bmiN * 0.9);
  // Lean/athletic mass → upper-body tone. 0 when muscleMassKg is unknown/null.
  const muscleN = muscleKg > 0 ? clamp((muscleKg - 28) / 22, 0, 1) : 0; // 28kg→0, 50kg→1

  // Sex emphasis (shoulder vs hip). Bounded + gentle.
  let shoulder = 0.05;
  let hip = 0.05;
  if (gender === "maennlich") {
    shoulder = 0.12;
    hip = 0.02;
  } else if (gender === "weiblich") {
    shoulder = 0.0;
    hip = 0.12;
  }

  const v = new THREE.Vector3();

  // ── Hands (A-pose: they dangle at the outer-lower edge of the silhouette) ──
  // The hand fix is GEOMETRY-ONLY so the hologram shader, transparency, Fresnel
  // and scanlines stay byte-for-byte identical to the rest of the body. We (a)
  // fade the whole-body weight-spread out toward the extremities so heavier
  // bodies never get balloon hands, and (b) gently pull each hand's vertices
  // toward their own per-side centroid so the cluster reads slim and the
  // translucent double-sided fingers stop visually fanning out into "extra"
  // fingers. axN = horizontal distance from the body's vertical axis (0 centre,
  // 1 fingertip); the hand sits high-axN + lower-mid-ny.
  const handMaskOf = (ny: number, axN: number) => {
    const horiz = smoothstep(0.58, 0.74, axN);
    const vert = smoothstep(0.3, 0.37, ny) * (1 - smoothstep(0.5, 0.57, ny));
    return clamp(horiz * vert, 0, 1);
  };

  // Pass 1 — weighted per-side hand centroids on the ORIGINAL mesh.
  let sumLx = 0, sumLz = 0, wL = 0;
  let sumRx = 0, sumRz = 0, wR = 0;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ny = (v.y - minY) / h;
    const m = handMaskOf(ny, Math.abs(v.x) / halfW);
    if (m <= 0) continue;
    if (v.x >= 0) { sumRx += v.x * m; sumRz += v.z * m; wR += m; }
    else { sumLx += v.x * m; sumLz += v.z * m; wL += m; }
  }
  const cRx = wR > 0 ? sumRx / wR : 0;
  const cRz = wR > 0 ? sumRz / wR : 0;
  const cLx = wL > 0 ? sumLx / wL : 0;
  const cLz = wL > 0 ? sumLz / wL : 0;

  // Pass 2 — apply the silhouette morph + the hand slim.
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ny = (v.y - minY) / h; // 0 feet … 1 head
    const axN = Math.abs(v.x) / halfW; // 0 centre … 1 fingertip
    // Weight-spread stays on the torso/limbs but fades to zero at the
    // extremities so the hands/forearms are never inflated by it.
    const coreMask = 1 - smoothstep(0.5, 0.72, axN);

    // Vertical region weights (Gaussian/smoothstep bells along the body).
    const shoulderW = smoothstep(0.52, 0.78, ny) * (1 - smoothstep(0.86, 0.98, ny));
    const chestBand = Math.exp(-Math.pow((ny - 0.66) / 0.08, 2)); // pecs / upper back
    const hipBand = Math.exp(-Math.pow((ny - 0.47) / 0.09, 2)); // pelvis
    const waistBand = Math.exp(-Math.pow((ny - 0.55) / 0.12, 2)); // mid-trunk
    const thighBand = Math.exp(-Math.pow((ny - 0.3) / 0.12, 2)); // glutes + thighs
    const neckBand = Math.exp(-Math.pow((ny - 0.88) / 0.05, 2)); // neck / lower face

    // Width (X): sex taper + lean upper-body tone + fat spread across the frame,
    // all gated by coreMask so it only shapes the trunk, never the hands.
    const widthAdd =
      shoulder * shoulderW +
      hip * hipBand +
      muscleN * (0.1 * shoulderW + 0.04 * chestBand) +
      fullness *
        (0.16 * waistBand + 0.09 * hipBand + 0.12 * thighBand + 0.05 * neckBand);
    v.x = v.x * (1 + widthAdd * coreMask);

    // Depth (Z): the front (z>0) carries belly + a little chest/thigh/neck; the
    // back (z<0) fills a touch too, so weight reads as real volume from the side.
    if (v.z > 0) {
      const front =
        (fullness * (0.4 * waistBand + 0.14 * thighBand + 0.1 * neckBand) +
          muscleN * 0.1 * chestBand) * coreMask;
      v.z = v.z * (1 + front) + fullness * 0.25 * halfW * waistBand * coreMask;
    } else {
      const back = fullness * (0.1 * waistBand + 0.08 * thighBand) * coreMask;
      v.z = v.z * (1 + back);
    }

    // Slim the hands toward their own per-side centroid (up to ~28% tighter in
    // the hand core, feathered into the wrist). Pulls fingers together → fewer
    // overlapping translucent edges → no more "8-finger" ghosting; coreMask is
    // ~0 here so the width morph above already left the hands untouched.
    const hm = handMaskOf(ny, axN);
    if (hm > 0) {
      const slim = 1 - 0.28 * hm;
      if (v.x >= 0) {
        v.x = cRx + (v.x - cRx) * slim;
        v.z = cRz + (v.z - cRz) * slim;
      } else {
        v.x = cLx + (v.x - cLx) * slim;
        v.z = cLz + (v.z - cLz) * slim;
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();

  // Overall size: height → uniform scale, BMI/fat/muscle → extra girth (x,z).
  const overall = clamp(mapClamp(heightCm, 150, 200, 0.92, 1.12), 0.86, 1.16);
  const girth = clamp(1 + bmiN * 0.2 + fatN * 0.08 + muscleN * 0.04, 0.82, 1.4);
  return { overall, girth };
}

// Light-blue anatomical HOLOGRAM material — a self-lit custom shader so the body
// reads as a translucent medical body-scan (a real body seen "from the outside"),
// not an opaque plastic mannequin. Fresnel makes the silhouette/anatomy edges
// glow and turns the figure see-through toward its centre, so it looks like a
// volumetric scan on the white stage. It self-lights (view-space form shading),
// needs no scene lights, and only the score uniform animates it (never recompute).
function makeHologramMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uScore: { value: 0.7 },
      uWarn: { value: 0 },
      uTime: { value: 0 },
      uCore: { value: new THREE.Vector3(...COL.core) },
      uEdge: { value: new THREE.Vector3(...COL.edge) },
      uDeep: { value: new THREE.Vector3(...COL.deep) },
      uWarnEdge: { value: new THREE.Vector3(...COL.warnEdge) },
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosV = mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uScore;
      uniform float uWarn;
      uniform float uTime;
      uniform vec3 uCore;
      uniform vec3 uEdge;
      uniform vec3 uDeep;
      uniform vec3 uWarnEdge;
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying float vY;
      void main() {
        vec3 n = normalize(vNormalV);
        if (!gl_FrontFacing) n = -n;        // two-sided volume
        vec3 v = normalize(-vPosV);
        float ndv = max(dot(n, v), 0.0);
        float fres = pow(1.0 - ndv, 2.4);   // bright grazing edges
        // Soft form shading from an upper-left key (view space) for roundness.
        vec3 keyDir = normalize(vec3(-0.5, 0.8, 0.7));
        float diff = clamp(dot(n, keyDir) * 0.5 + 0.5, 0.0, 1.0);
        vec3 base = mix(uDeep, uCore, diff);
        vec3 edgeCol = mix(uEdge, uWarnEdge, clamp(uWarn, 0.0, 1.0));
        vec3 col = mix(base, edgeCol, fres);
        col += uCore * (uScore * 0.12);     // faint score glow
        col += 0.035 * sin(vY * 26.0 - uTime * 1.6); // subtle scan shimmer
        // See-through centre, solid glowing edges → volumetric scan on white.
        float aCenter = 0.30 + uScore * 0.12;
        float a = clamp(mix(aCenter, 0.96, fres), 0.0, 1.0);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

// ──────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────

export function DigitalTwinBody3D({
  score,
  warning,
  body,
  height = 440,
  pulseTrigger,
  onZoneTap,
  faceMeshVersion = 0,
}: DigitalTwinBody3DProps) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  // Live prop mirror for the imperative render loop.
  const live = useRef({ score, warning, reducedMotion });
  useEffect(() => {
    live.current = { score, warning, reducedMotion };
  }, [score, warning, reducedMotion]);

  // Glow-pulse: record the wall-clock timestamp when pulseTrigger changes.
  // The render loop reads this to compute a Gaussian envelope on uScore.
  const pulseStartMs = useRef<number>(-99999);
  useEffect(() => {
    if (pulseTrigger != null && pulseTrigger > 0) {
      pulseStartMs.current = Date.now();
    }
  }, [pulseTrigger]);

  // Keep onZoneTap stable across renders (avoids stale-closure in gesture).
  const onZoneTapRef = useRef(onZoneTap);
  useEffect(() => { onZoneTapRef.current = onZoneTap; }, [onZoneTap]);

  // Rotation / inertia (Y axis only — the body spins in place).
  const rotY = useRef(0);
  const vel = useRef(0);
  const dragging = useRef(false);
  const startRot = useRef(0);
  const lastDx = useRef(0);

  const baseScale = useRef({ x: 1, y: 1, z: 1 });

  const bodyRef = useRef<THREE.Group | null>(null);
  const shellRef = useRef<THREE.ShaderMaterial | null>(null);
  const rafRef = useRef<number | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  // Bumped on every teardown so any still-scheduled render loop from a previous
  // GL context (e.g. after a body-param remount or a failed load) stops itself.
  const glGen = useRef(0);
  const disposables = useRef<{
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
  }>({ geos: [], mats: [] });

  // Fully tears down the current GL context: invalidates the render loop,
  // disposes every tracked geometry/material + the renderer, and clears refs.
  // Safe to call repeatedly (unmount, GLView re-create, error fallback).
  const cleanupGl = useCallback(() => {
    glGen.current += 1;
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    for (const g of disposables.current.geos) g.dispose();
    for (const m of disposables.current.mats) m.dispose();
    disposables.current = { geos: [], mats: [] };
    rendererRef.current?.dispose?.();
    rendererRef.current = null;
    bodyRef.current = null;
    shellRef.current = null;
  }, []);

  useEffect(() => cleanupGl, [cleanupGl]);

  const pan = Gesture.Pan()
    .runOnJS(true)
    .onBegin(() => {
      dragging.current = true;
      vel.current = 0;
      lastDx.current = 0;
      startRot.current = rotY.current;
    })
    .onUpdate((e) => {
      const dx = e.translationX * 0.011;
      vel.current = dx - lastDx.current;
      lastDx.current = dx;
      rotY.current = startRot.current + dx;
    })
    .onFinalize(() => {
      dragging.current = false;
    });

  // Tap gesture: classify Y position into a body zone and call back.
  // Uses Gesture.Exclusive so a short press fires the tap callback while a
  // drag still rotates the body as before.
  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(300)
    .onEnd((e, success) => {
      if (!success || !onZoneTapRef.current) return;
      const relY = e.y / height;
      const zone =
        relY < 0.15 ? "head" :
        relY < 0.36 ? "chest" :
        relY < 0.60 ? "torso" :
        relY < 0.80 ? "hips" : "legs";
      onZoneTapRef.current(zone);
    });

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    // Tear down any previous context (GLView re-create / body-param remount)
    // before building, and tag this build's generation so a stale loop can stop.
    cleanupGl();
    const myGen = glGen.current;
    setReady(false);
    try {
      const track = <T extends THREE.BufferGeometry | THREE.Material>(
        x: T,
      ): T => {
        if (x instanceof THREE.BufferGeometry) disposables.current.geos.push(x);
        else disposables.current.mats.push(x as THREE.Material);
        return x;
      };

      const width = gl.drawingBufferWidth;
      const drawH = gl.drawingBufferHeight;

      const renderer = new Renderer({ gl });
      rendererRef.current = renderer;
      renderer.setSize(width, drawH);
      renderer.setClearColor(STAGE_CLEAR, 1);
      // The hologram body + ground shadow are custom shaders that author their
      // own sRGB colors, so tone mapping is OFF (it would only shift the blue).
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / drawH, 0.1, 1000);
      camera.position.set(0, 0, 7.4);
      camera.lookAt(0, 0, 0);

      // The hologram body shader self-lights (Fresnel + view-space form shading)
      // and the ground shadow is its own shader, so the scene needs no lights.

      // Start rendering immediately (clean white stage) while the model loads.
      const clock = new THREE.Clock();
      const render = () => {
        if (glGen.current !== myGen) return; // a newer context took over — stop
        rafRef.current = requestAnimationFrame(render);
        const t = clock.getElapsedTime();
        const L = live.current;
        const rm = L.reducedMotion;
        const rawS = clamp(L.score, 0, 100) / 100;
        // Glow-pulse envelope: brief brightness surge after tracking (Gaussian,
        // ~2.5 s decay). No-ops when reducedMotion is on or before first pulse.
        const pulseAge = (Date.now() - pulseStartMs.current) / 1000;
        const pulse = L.reducedMotion || pulseAge > 2.5 ? 0 : Math.exp(-pulseAge * pulseAge * 2.5) * 0.45;
        const s = Math.min(1, rawS + pulse);
        const body3d = bodyRef.current;

        if (body3d) {
          if (!dragging.current) {
            rotY.current += vel.current;
            vel.current *= 0.94;
            if (Math.abs(vel.current) < 0.0004) {
              vel.current = 0;
              if (!rm) rotY.current += 0.0018; // gentle idle spin
            }
          }
          body3d.rotation.y = rotY.current;
          const breathe = rm ? 1 : 1 + Math.sin(t * (1.0 + s * 0.5)) * 0.012;
          body3d.scale.set(
            baseScale.current.x * breathe,
            baseScale.current.y * breathe,
            baseScale.current.z * breathe,
          );

          const shell = shellRef.current;
          if (shell) {
            // Score-reactive hologram: denser/brighter with a higher score, a
            // faint warm edge on overload — the body only ever VISUALIZES the
            // score, it never recomputes it.
            shell.uniforms.uScore.value = s;
            shell.uniforms.uWarn.value = L.warning ? 1 : 0;
            shell.uniforms.uTime.value = rm ? 0 : t;
          }
        }

        renderer.render(scene, camera);
        gl.endFrameEXP();
      };
      render();

      // ── Load face mesh + body model concurrently ──
      const [gltf, storedFaceMesh] = await Promise.all([
        loadGltf(),
        loadStoredFaceMesh(),
      ]);
      // A newer context (remount/unmount) may have taken over while loading —
      // bail before touching any shared ref/state for a dead context.
      if (glGen.current !== myGen) return;
      const geo = track(buildBakedGeometry(gltf));
      const { overall, girth } = morphSilhouette(geo, body);

      const shell = track(makeHologramMaterial());
      shellRef.current = shell;
      const bodyMesh = new THREE.Mesh(geo, shell);

      const group = new THREE.Group();
      group.add(bodyMesh);

      // ── Ground shadow — soft radial gradient circle beneath the feet ──
      // Grounds the figure on the white stage; does not rotate (circular, Y-flat).
      // Sized to the body's standing footprint (depth-based) so it works
      // regardless of the source mesh's unit scale.
      const gbb = geo.boundingBox!;
      const footR = Math.max(0.2, ((gbb.max.z - gbb.min.z) / 2) * 1.6);
      const shadowGeo = track(new THREE.CircleGeometry(footR, 48));
      shadowGeo.rotateX(-Math.PI / 2); // lay flat in the XZ plane
      const shadowMat = track(
        new THREE.ShaderMaterial({
          uniforms: {},
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            varying vec2 vUv;
            void main() {
              float d = length(vUv - vec2(0.5)) * 2.0;
              float a = (1.0 - smoothstep(0.0, 1.0, d)) * 0.28;
              gl_FragColor = vec4(0.0, 0.0, 0.0, a);
            }
          `,
          transparent: true,
          depthWrite: false,
        }),
      );
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      // Place just below the feet (geo.boundingBox is in local/pre-scale space)
      shadowMesh.position.y = geo.boundingBox!.min.y - 0.01;
      group.add(shadowMesh);

      // ── Face mesh (optional, loaded from ARKit scan) ──
      // If the user has scanned their face, overlay it on the head in the same
      // hologram shader so it reads as a seamless part of the hologram body.
      // Falls back gracefully to the body-only view when no mesh is stored.
      if (storedFaceMesh && storedFaceMesh.vertices.length > 0) {
        try {
          const faceBB = geo.boundingBox!;
          const faceGeo = track(buildFaceGeometry(storedFaceMesh, faceBB));
          // Share the SAME material instance as the body shell so the face
          // always animates in perfect sync with the body (uScore, uWarn, uTime).
          const faceMesh = new THREE.Mesh(faceGeo, shell);
          group.add(faceMesh);
        } catch (faceErr) {
          // Face mesh build failure is non-fatal — body renders without it.
          console.warn("[DigitalTwinBody3D] Face mesh build failed:", faceErr);
        }
      }

      // Lean factor: the base mesh is naturally broad; pulling X/Z in by ~12%
      // gives a more athletic silhouette without touching the morph logic.
      const LEAN = 0.88;
      group.scale.set(overall * girth * LEAN, overall, overall * girth * LEAN);
      baseScale.current = {
        x: overall * girth * LEAN,
        y: overall,
        z: overall * girth * LEAN,
      };
      scene.add(group);
      bodyRef.current = group;

      // Frame the camera to the (scaled) body with margin for rotation.
      const box = new THREE.Box3().setFromObject(group);
      const size = new THREE.Vector3();
      box.getSize(size);
      const fov = (camera.fov * Math.PI) / 180;
      const dist = (size.y / 2 / Math.tan(fov / 2)) * 1.55;
      camera.position.set(0, 0, Math.max(4, dist));
      // Look slightly above absolute center so the full figure is well-framed
      // (more head-room, less dead space above the head).
      camera.lookAt(0, size.y * 0.05, 0);
      camera.updateProjectionMatrix();

      setReady(true);
    } catch (err) {
      // Ignore failures from a context that has already been superseded —
      // tearing down / forcing fallback here would kill the newer valid context.
      if (glGen.current !== myGen) return;
      console.warn("[DigitalTwinBody3D] GL/model init failed, falling back:", err);
      cleanupGl();
      setFailed(true);
    }
  };

  if (failed) {
    return <DigitalTwinBody score={score} warning={warning} body={body} onZoneTap={onZoneTap} />;
  }

  return (
    <View style={{ width: "100%" }}>
      <GestureDetector gesture={Gesture.Exclusive(tap, pan)}>
        <View
          style={[
            styles.stage,
            { height, backgroundColor: STAGE_HEX, borderColor: c.border },
          ]}
        >
          <GlErrorBoundary onError={() => { cleanupGl(); setFailed(true); }}>
            <GLView
              key={`${body?.heightCm ?? "-"}|${body?.weightKg ?? "-"}|${body?.bodyFatPct ?? "-"}|${body?.gender ?? "-"}|face:${faceMeshVersion}`}
              style={StyleSheet.absoluteFill}
              onContextCreate={onContextCreate}
            />
          </GlErrorBoundary>
          {/* Loading indicator — shown while model loads */}
          {!ready ? (
            <View pointerEvents="none" style={styles.loading}>
              <Feather name="loader" size={16} color={c.tertiary} />
              <Text style={[styles.loadingText, { color: c.secondary }]}>
                Zwilling wird geladen …
              </Text>
            </View>
          ) : null}
          {/* Live-model status chip — top-left, subtle */}
          {ready ? (
            <View
              pointerEvents="none"
              style={[styles.liveChip, { backgroundColor: c.surface, borderColor: c.border }]}
            >
              <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: c.ink }} />
              <Text style={[styles.liveText, { color: c.secondary }]}>Live-Modell aktiv</Text>
            </View>
          ) : null}
          {/* Drag-to-rotate hint — small + understated */}
          <View
            pointerEvents="none"
            style={[styles.hint, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <Feather name="rotate-cw" size={10} color={c.tertiary} />
            <Text style={[styles.hintText, { color: c.tertiary }]}>
              ziehen zum Drehen
            </Text>
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: "100%",
    overflow: "hidden",
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
  },
  loading: {
    position: "absolute",
    alignSelf: "center",
    top: "46%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  hint: {
    position: "absolute",
    bottom: 10,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    opacity: 0.9,
  },
  hintText: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
  },
  liveChip: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  liveText: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
  },
});
