// FoodLoop — Digital Twin Body 3D (real WebGL hologram).
//
// A real, finger-rotatable, translucent-blue medical HOLOGRAM of a human body,
// rendered with expo-gl + three from a rigged glTF mannequin (Mixamo X Bot,
// faceless — see assets/models/twin/LICENSE.md). It rotates IN PLACE around its
// own vertical Y axis (the camera never moves) and its SILHOUETTE adapts to the
// user's body data (height / weight / body-fat / sex), so the twin actually
// reflects the person it belongs to.
//
// It only VISUALIZES the Biological Score / pillar scores — it NEVER recomputes
// the score (that stays in lib/scoreEngine via the context).
//
// HOW IT WORKS (robustness):
//  - The GLB is a *skinned* mesh. Custom shaders on skinned meshes are fragile,
//    so we POSE the skeleton (bundled "idle" → natural standing A-pose) and then
//    BAKE the skinned vertices into a plain static geometry via
//    SkinnedMesh.applyBoneTransform. From then on it's an ordinary mesh: full
//    control over the hologram shader + the data-driven silhouette morph, and no
//    per-frame skinning cost.
//  - Body data → a parametric vertex morph (sex shoulder/hip taper + body-fat
//    belly/waist) plus a group scale (height = overall size, BMI = girth).
//  - Four anatomical zones (Mind=head, Recover=chest, Fuel=abdomen, Move=legs)
//    each get an inner additive glow (intensity = that pillar's score; limiting
//    pillar → orange, overload → red) shining through the translucent shell, and
//    an invisible raycast proxy so any zone is tappable from any angle.
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The blue
// medical-hologram look is approved for THIS twin screen only — every blue/
// orange/red token lives locally in this file and constants/colors.ts is never
// touched.
//
// Graceful fallback: on any asset / GL / parse error it renders the existing
// <DigitalTwinBody> (the SVG/PNG twin) with the same props, so the screen never
// breaks. Reduced-motion snaps all ambient motion static.

import { Feather } from "@expo/vector-icons";
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import {
  EncodingType,
  readAsStringAsync,
} from "expo-file-system/legacy";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { useRouter } from "expo-router";
import { Renderer } from "expo-three";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import * as THREE from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { DigitalTwinBody } from "@/components/DigitalTwinBody";
import { tapFeedback } from "@/components/ui";
import type { Gender, PillarKey } from "@/lib/types";

// The faceless rigged mannequin (Mixamo X Bot via three.js examples).
const MODEL = require("../assets/models/twin/body.glb");

export interface TwinZoneDetail {
  pillar: PillarKey;
  label: string;
  score: number;
  state: string;
  influence: string;
  action: string;
  route: string;
}

export interface TwinBodyParams {
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  gender: Gender;
}

export interface DigitalTwinBody3DProps {
  score: number;
  pillarScores: Record<PillarKey, number>;
  limitingPillar: PillarKey;
  warning: boolean;
  zones: Record<PillarKey, TwinZoneDetail>;
  /** User body data — drives the silhouette. */
  body?: TwinBodyParams;
  /** Stage height (px). */
  height?: number;
}

// ── Local, twin-only palette (scoped override — NOT in constants/colors.ts) ──
const COL = {
  bg: 0x05080f,
  blueCore: 0x1a4f9e,
  blueRim: 0x9fd4ff,
  orangeCore: 0x7a3a12,
  orangeRim: 0xffb27a,
  warnCore: 0x6e1f22,
  warnRim: 0xff8a8f,
  particle: 0x7fb6ff,
};

const PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

// Anatomical zones along the body (fraction of height from the FEET up).
type ZoneCfg = {
  pillar: PillarKey;
  frac: number;
  glowR: number; // glow sphere radius as a fraction of body height
  boxH: number; // raycast box half-height as a fraction of body height
  boxW: number; // raycast box half-width as a fraction of body width
};
const ZONES: ZoneCfg[] = [
  { pillar: "mind", frac: 0.92, glowR: 0.1, boxH: 0.07, boxW: 0.4 },
  { pillar: "recover", frac: 0.73, glowR: 0.13, boxH: 0.09, boxW: 0.62 },
  { pillar: "fuel", frac: 0.58, glowR: 0.12, boxH: 0.09, boxW: 0.56 },
  { pillar: "move", frac: 0.28, glowR: 0.14, boxH: 0.18, boxW: 0.62 },
];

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

// Pose the skeleton (idle → natural standing) then bake the skinned vertices of
// every SkinnedMesh into ONE plain static geometry in world space.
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
    const mesh = obj as THREE.SkinnedMesh;
    if (!(mesh as THREE.Object3D & { isSkinnedMesh?: boolean }).isSkinnedMesh)
      return;
    const src = mesh.geometry;
    const pos = src.attributes.position;
    const out = new Float32Array(pos.count * 3);
    mesh.updateMatrixWorld(true);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v); // skin → mesh-local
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

  if (baked.length === 0) throw new Error("no skinned mesh in model");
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

// Data-driven silhouette: a parametric vertex morph (sex shoulder/hip taper +
// body-fat belly/waist). Honest — a single base mesh can only suggest build, so
// every factor is gentle and bounded; height + weight read most clearly, sex is
// subtle. Returns the standing body height for framing/zone placement.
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
  const gender = body?.gender ?? "keine_angabe";

  const bmi = weightKg / Math.pow(Math.max(120, heightCm) / 100, 2);
  const fatN = clamp((bodyFat - 12) / 23, 0, 1); // 12% → 0, 35% → 1
  const bmiN = clamp((bmi - 21) / 11, 0, 1); // 21 → 0, 32 → 1
  const fullness = Math.max(fatN, bmiN * 0.85);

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
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ny = (v.y - minY) / h; // 0 feet … 1 head

    // Shoulder band (upper torso) and hip band (pelvis) weights.
    const shoulderW = smoothstep(0.52, 0.78, ny) * (1 - smoothstep(0.86, 0.98, ny));
    const hipBand = Math.exp(-Math.pow((ny - 0.47) / 0.09, 2));
    const waistBand = Math.exp(-Math.pow((ny - 0.55) / 0.12, 2));

    // Width (X): taper for sex + overall fullness in the trunk.
    const xScale =
      1 +
      shoulder * shoulderW +
      hip * hipBand +
      fullness * (0.16 * waistBand + 0.06 * hipBand);
    v.x = v.x * xScale;

    // Depth (Z): belly pushes the front (z>0) out in the mid-trunk.
    if (v.z > 0) {
      const belly = fullness * 0.4 * waistBand;
      v.z = v.z * (1 + belly) + belly * halfW * 0.25;
    } else {
      v.z = v.z * (1 + fullness * 0.06 * waistBand);
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();

  // Overall size: height → uniform scale, BMI/fat → extra girth (x,z).
  const overall = clamp(mapClamp(heightCm, 150, 200, 0.92, 1.12), 0.86, 1.16);
  const girth = clamp(1 + bmiN * 0.16 + fatN * 0.06, 0.9, 1.32);
  return { overall, girth, h, halfW, minY };
}

function makeShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(COL.blueCore) },
      uRim: { value: new THREE.Color(COL.blueRim) },
      uPower: { value: 2.4 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vP = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uCore;
      uniform vec3 uRim;
      uniform float uPower;
      uniform float uIntensity;
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vec3 view = normalize(-vP);
        float f = pow(1.0 - max(dot(normalize(vN), view), 0.0), uPower);
        vec3 col = mix(uCore, uRim, f) * uIntensity;
        float a = clamp(0.07 + f * 0.82, 0.0, 1.0);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function makeGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(COL.blueRim) },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vP = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uCore;
      uniform float uIntensity;
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vec3 view = normalize(-vP);
        float f = max(dot(normalize(vN), view), 0.0);
        float a = pow(f, 2.0) * uIntensity;
        gl_FragColor = vec4(uCore * (0.6 + uIntensity * 0.6), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

// ──────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────
type GlowMat = THREE.ShaderMaterial;

export function DigitalTwinBody3D({
  score,
  pillarScores,
  limitingPillar,
  warning,
  zones,
  body,
  height = 440,
}: DigitalTwinBody3DProps) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<PillarKey | null>(null);

  // Live prop mirror for the imperative render loop.
  const live = useRef({
    score,
    pillarScores,
    limitingPillar,
    warning,
    reducedMotion,
    selected,
  });
  useEffect(() => {
    live.current = {
      score,
      pillarScores,
      limitingPillar,
      warning,
      reducedMotion,
      selected,
    };
  }, [score, pillarScores, limitingPillar, warning, reducedMotion, selected]);

  // Rotation / inertia (Y axis only — the body spins in place).
  const rotY = useRef(0);
  const vel = useRef(0);
  const dragging = useRef(false);
  const startRot = useRef(0);
  const lastDx = useRef(0);

  const layout = useRef({ w: 1, h: 1 });
  const baseScale = useRef({ x: 1, y: 1, z: 1 });

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const proxiesRef = useRef<THREE.Object3D[]>([]);
  const glowRef = useRef<Record<PillarKey, GlowMat> | null>(null);
  const shellRef = useRef<THREE.ShaderMaterial | null>(null);
  const rafRef = useRef<number | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const raycaster = useRef(new THREE.Raycaster());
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
    proxiesRef.current = [];
    glowRef.current = null;
    shellRef.current = null;
    cameraRef.current = null;
  }, []);

  useEffect(() => cleanupGl, [cleanupGl]);

  const selectFromPoint = (px: number, py: number) => {
    const cam = cameraRef.current;
    if (!cam || proxiesRef.current.length === 0) return;
    const ndc = new THREE.Vector2(
      (px / layout.current.w) * 2 - 1,
      -(py / layout.current.h) * 2 + 1,
    );
    raycaster.current.setFromCamera(ndc, cam);
    const hits = raycaster.current.intersectObjects(proxiesRef.current, false);
    for (const hit of hits) {
      const zone = hit.object.userData?.zone as PillarKey | undefined;
      if (zone) {
        tapFeedback();
        setSelected((prev) => (prev === zone ? null : zone));
        return;
      }
    }
    setSelected(null);
  };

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

  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDistance(12)
    .onEnd((e) => selectFromPoint(e.x, e.y));

  const gesture = Gesture.Race(pan, tap);

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    // Tear down any previous context (GLView re-create / body-param remount)
    // before building, and tag this build's generation so a stale loop can stop.
    cleanupGl();
    const myGen = glGen.current;
    setReady(false);
    setSelected(null);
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
      renderer.setClearColor(COL.bg, 1);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / drawH, 0.1, 100);
      camera.position.set(0, 0, 7.4);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      scene.add(new THREE.AmbientLight(0x4a78c8, 0.6));
      const key = new THREE.PointLight(0x9fd4ff, 1.1);
      key.position.set(4, 5, 6);
      scene.add(key);

      // Radial navy backdrop.
      const bg = new THREE.Mesh(
        track(new THREE.PlaneGeometry(30, 30)),
        track(
          new THREE.ShaderMaterial({
            uniforms: {
              uInner: { value: new THREE.Color(0x12305c) },
              uOuter: { value: new THREE.Color(COL.bg) },
            },
            vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
            fragmentShader: `
              uniform vec3 uInner; uniform vec3 uOuter; varying vec2 vUv;
              void main(){ float d=distance(vUv, vec2(0.5,0.55)); float g=smoothstep(0.62,0.05,d);
                gl_FragColor=vec4(mix(uOuter,uInner,g),1.0); }
            `,
            depthWrite: false,
            depthTest: false,
          }),
        ),
      );
      bg.position.set(0, 0, -6);
      bg.renderOrder = -1;
      scene.add(bg);

      // Particle field.
      const pCount = Platform.OS === "web" ? 90 : 130;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 4.2;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 5.0;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
      }
      const pGeo = track(new THREE.BufferGeometry());
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      const particles = new THREE.Points(
        pGeo,
        track(
          new THREE.PointsMaterial({
            color: COL.particle,
            size: 0.045,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
          }),
        ),
      );
      scene.add(particles);

      // Start rendering immediately (backdrop + particles) while the model loads.
      const clock = new THREE.Clock();
      const render = () => {
        if (glGen.current !== myGen) return; // a newer context took over — stop
        rafRef.current = requestAnimationFrame(render);
        const t = clock.getElapsedTime();
        const L = live.current;
        const rm = L.reducedMotion;
        const s = clamp(L.score, 0, 100) / 100;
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

          if (shellRef.current) {
            shellRef.current.uniforms.uIntensity.value = 0.85 + s * 0.4;
            const warnTint = !rm && L.warning;
            (shellRef.current.uniforms.uRim.value as THREE.Color).setHex(
              warnTint ? COL.warnRim : COL.blueRim,
            );
          }

          if (glowRef.current) {
            for (const pk of PILLARS) {
              const mat = glowRef.current[pk];
              const pv = clamp((L.pillarScores[pk] ?? 60) / 100, 0, 1);
              let intensity = 0.45 + pv * 1.0;
              const isLimiting = L.limitingPillar === pk;
              const weak = pv < 0.45;
              if (L.warning && isLimiting) {
                (mat.uniforms.uCore.value as THREE.Color).setHex(COL.warnRim);
              } else if (isLimiting) {
                (mat.uniforms.uCore.value as THREE.Color).setHex(COL.orangeRim);
              } else {
                (mat.uniforms.uCore.value as THREE.Color).setHex(COL.blueRim);
              }
              if (!rm && (isLimiting || weak || L.warning)) {
                const speed = weak ? 4.0 : 2.6;
                intensity += (Math.sin(t * speed) * 0.5 + 0.5) * (weak ? 0.45 : 0.3);
              }
              if (L.selected === pk) intensity += 0.5;
              mat.uniforms.uIntensity.value = intensity;
            }
          }
        }

        if (!rm) {
          particles.rotation.y = t * 0.05;
          particles.position.y = Math.sin(t * 0.3) * 0.1;
        }

        renderer.render(scene, camera);
        gl.endFrameEXP();
      };
      render();

      // ── Load + bake + morph the body (async) ──
      const gltf = await loadGltf();
      // A newer context (remount/unmount) may have taken over while the GLB was
      // loading — bail before touching any shared ref/state for a dead context.
      if (glGen.current !== myGen) return;
      const geo = track(buildBakedGeometry(gltf));
      const { overall, girth, h, halfW, minY } = morphSilhouette(geo, body);

      const shell = track(makeShellMaterial());
      shellRef.current = shell;
      const bodyMesh = new THREE.Mesh(geo, shell);

      const group = new THREE.Group();
      group.add(bodyMesh);

      // Inner zone glows + invisible raycast proxies (in pre-scale geometry
      // space, so they scale + rotate with the body).
      const glow: Record<PillarKey, GlowMat> = {
        recover: track(makeGlowMaterial()),
        move: track(makeGlowMaterial()),
        fuel: track(makeGlowMaterial()),
        mind: track(makeGlowMaterial()),
      };
      glowRef.current = glow;
      const proxies: THREE.Object3D[] = [];
      const width3 = halfW * 2;
      for (const z of ZONES) {
        const y = minY + z.frac * h;
        const glowMesh = new THREE.Mesh(
          track(new THREE.SphereGeometry(z.glowR * h, 20, 16)),
          glow[z.pillar],
        );
        glowMesh.position.set(0, y, 0);
        group.add(glowMesh);

        const proxy = new THREE.Mesh(
          track(
            new THREE.BoxGeometry(
              Math.max(0.2, width3 * z.boxW),
              z.boxH * h * 2,
              Math.max(0.4, halfW * 1.6),
            ),
          ),
          track(new THREE.MeshBasicMaterial({ visible: false })),
        );
        proxy.position.set(0, y, 0);
        proxy.userData.zone = z.pillar;
        group.add(proxy);
        proxies.push(proxy);
      }
      proxiesRef.current = proxies;

      group.scale.set(overall * girth, overall, overall * girth);
      baseScale.current = {
        x: overall * girth,
        y: overall,
        z: overall * girth,
      };
      scene.add(group);
      bodyRef.current = group;

      // Frame the camera to the (scaled) body with margin for rotation.
      const box = new THREE.Box3().setFromObject(group);
      const size = new THREE.Vector3();
      box.getSize(size);
      const fov = (camera.fov * Math.PI) / 180;
      const dist = (size.y / 2 / Math.tan(fov / 2)) * 1.45;
      camera.position.set(0, 0, Math.max(4, dist));
      camera.lookAt(0, 0, 0);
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
    return (
      <DigitalTwinBody
        score={score}
        pillarScores={pillarScores}
        limitingPillar={limitingPillar}
        warning={warning}
        zones={zones}
        body={body}
      />
    );
  }

  const detail = selected ? zones[selected] : null;

  return (
    <View style={{ width: "100%" }}>
      <GestureDetector gesture={gesture}>
        <View
          style={[styles.stage, { height }]}
          onLayout={(e) => {
            layout.current = {
              w: e.nativeEvent.layout.width,
              h: e.nativeEvent.layout.height,
            };
          }}
        >
          <GLView
            key={`${body?.heightCm ?? "-"}|${body?.weightKg ?? "-"}|${body?.bodyFatPct ?? "-"}|${body?.gender ?? "-"}`}
            style={StyleSheet.absoluteFill}
            onContextCreate={onContextCreate}
          />
          {!ready ? (
            <View pointerEvents="none" style={styles.loading}>
              <Feather name="loader" size={16} color="rgba(159,212,255,0.8)" />
              <Text style={styles.loadingText}>Zwilling wird geladen …</Text>
            </View>
          ) : (
            <View pointerEvents="none" style={styles.hint}>
              <Feather name="rotate-cw" size={12} color="rgba(159,212,255,0.7)" />
              <Text style={styles.hintText}>Ziehen zum Drehen · tippen für Details</Text>
            </View>
          )}
        </View>
      </GestureDetector>

      {detail ? (
        <View style={styles.callout}>
          <View style={styles.calloutHead}>
            <Text style={styles.calloutTitle}>{detail.label}</Text>
            <View style={styles.calloutScorePill}>
              <Text style={styles.calloutScore}>{Math.round(detail.score)}</Text>
            </View>
            <Pressable
              hitSlop={10}
              onPress={() => setSelected(null)}
              style={styles.calloutClose}
            >
              <Feather name="x" size={16} color="rgba(230,240,255,0.7)" />
            </Pressable>
          </View>
          <Text style={styles.calloutState}>{detail.state}</Text>
          <Text style={styles.calloutInfluence}>{detail.influence}</Text>
          {detail.route ? (
            <Pressable
              style={styles.calloutAction}
              onPress={() => {
                tapFeedback();
                router.push(detail.route as never);
              }}
            >
              <Feather name="arrow-right-circle" size={15} color="#0a1830" />
              <Text style={styles.calloutActionText}>{detail.action}</Text>
            </Pressable>
          ) : (
            <Text style={styles.calloutInfluence}>{detail.action}</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: "100%",
    overflow: "hidden",
    borderRadius: 28,
    backgroundColor: "#05080f",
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
    color: "rgba(159,212,255,0.8)",
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  hint: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(10,24,48,0.55)",
  },
  hintText: {
    color: "rgba(159,212,255,0.7)",
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },
  callout: {
    marginTop: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#0a1830",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(159,212,255,0.25)",
  },
  calloutHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  calloutTitle: {
    color: "#eaf2ff",
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    flex: 1,
  },
  calloutScorePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(159,212,255,0.15)",
  },
  calloutScore: { color: "#9fd4ff", fontFamily: "Inter_700Bold", fontSize: 14 },
  calloutClose: { padding: 2 },
  calloutState: {
    color: "#9fd4ff",
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    marginTop: 10,
  },
  calloutInfluence: {
    color: "rgba(220,232,250,0.78)",
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  calloutAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: "#9fd4ff",
  },
  calloutActionText: { color: "#0a1830", fontFamily: "Inter_700Bold", fontSize: 14 },
});
