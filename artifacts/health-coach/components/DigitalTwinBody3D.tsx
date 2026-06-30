// FoodLoop — Digital Twin Body 3D (real WebGL body).
//
// A real, finger-rotatable, solid-blue human body rendered with expo-gl +
// three from a rigged glTF mannequin (Mixamo X Bot, faceless — see
// assets/models/twin/LICENSE.md). Because it is a genuine 3D mesh it looks like
// a body from EVERY angle (front, side, back) — not a flat 2D silhouette. It
// rotates IN PLACE around its own vertical Y axis (the camera never moves) and
// its SILHOUETTE adapts to the user's body data (height / weight / body-fat /
// sex), so the twin actually reflects the person it belongs to.
//
// It only VISUALIZES the Biological Score — it NEVER recomputes the score (that
// stays in lib/scoreEngine via the context). The four pillar readouts live in
// <PillarInfluenceCards> BELOW the body, not on the anatomy.
//
// LIGHT SURFACE: the figure sits on a crisp white card (no dark stage). The
// shell uses a solid, fully-opaque Lambertian + Blinn-Phong + subtle Fresnel rim
// shader with a 3-point lighting rig: warm key (upper-left), cool fill (right),
// and a score-reactive Fresnel rim highlight. Background is #FFFFFF.
//
// HOW IT WORKS (robustness):
//  - The GLB is a *skinned* mesh. Custom shaders on skinned meshes are fragile,
//    so we POSE the skeleton (bundled "idle" → natural standing) and then BAKE
//    the skinned vertices into a plain static geometry via
//    SkinnedMesh.applyBoneTransform. From then on it's an ordinary mesh: full
//    control over the shell shader + the data-driven silhouette morph.
//  - Body data → a parametric vertex morph (sex shoulder/hip taper + body-fat
//    belly/waist) plus a group scale (height = overall size, BMI = girth).
//
// SCOPED COLOR OVERRIDE: the blue is approved for THIS twin body only — every
// blue/warn token lives locally in this file and constants/colors.ts is never
// touched. The HUD chrome (hint/loading) stays monochrome.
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
import { Renderer } from "expo-three";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import * as THREE from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { DigitalTwinBody, type TwinBodyParams } from "@/components/DigitalTwinBody";
import { useColors } from "@/hooks/useColors";

export type { TwinBodyParams };

// The faceless rigged mannequin (Mixamo X Bot via three.js examples).
const MODEL = require("../assets/models/twin/body.glb");

export interface DigitalTwinBody3DProps {
  score: number;
  warning: boolean;
  /** User body data — drives the silhouette. */
  body?: TwinBodyParams;
  /** Stage height (px). */
  height?: number;
}

// ── Local, twin-only palette (scoped override — NOT in constants/colors.ts) ──
// Solid realistic blue — reads as a tangible, lit human figure on a white card.
const COL = {
  bodyBase: 0x3b7dd8,   // lit-face blue
  bodyShadow: 0x1a4fa0, // shadow-side blue
  rimCore: 0x6faeff,    // Fresnel rim highlight (score-driven)
  warnRim: 0xff5a4d,    // overload warning rim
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
// subtle. Returns the standing body height for framing.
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
  return { overall, girth };
}

// Solid realistic blue body shader — Lambertian diffuse + Blinn-Phong specular
// + subtle Fresnel rim highlight, fully opaque (alpha = 1.0). Reads as a
// tangible human figure on the clean white stage.
//
// 3-point lighting encoded as uniforms (custom shader; Three.js lights are not
// wired to ShaderMaterial, so we carry the rig ourselves):
//   Key  — warm white from upper-left  → uKeyDir
//   Fill — cool white from right       → uFillDir
//   Rim  — score-reactive blue/orange  → Fresnel in uRimCol / uRimIntensity
function makeShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(COL.bodyBase) },
      uShadow: { value: new THREE.Color(COL.bodyShadow) },
      uRimCol: { value: new THREE.Color(COL.rimCore) },
      uRimIntensity: { value: 0.75 }, // score-driven: 0.5 → 1.0
      // Key light direction (upper-left, slightly forward): warm white
      uKeyDir: { value: new THREE.Vector3(-1.0, 1.5, 0.8).normalize() },
      // Fill light direction (right, elevated): cool complement
      uFillDir: { value: new THREE.Vector3(1.0, 0.7, 0.4).normalize() },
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
      uniform vec3 uBase;
      uniform vec3 uShadow;
      uniform vec3 uRimCol;
      uniform float uRimIntensity;
      uniform vec3 uKeyDir;
      uniform vec3 uFillDir;
      varying vec3 vN;
      varying vec3 vP;

      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(-vP);

        // Key light — primary Lambertian diffuse (warm, upper-left)
        float diff = max(dot(N, uKeyDir), 0.0);

        // Fill light — softer cool fill from the right
        float fill = max(dot(N, uFillDir), 0.0) * 0.28;

        // Ambient — minimum light so shadow side stays visible, not black
        float amb = 0.20;

        // Base color: blend shadow→lit color based on key-light diffuse
        vec3 col = mix(uShadow, uBase, clamp(diff * 0.9 + 0.15, 0.0, 1.0));

        // Apply lighting intensity (key + fill + ambient)
        float lit = amb + diff * 0.72 + fill;
        col *= lit;

        // Blinn-Phong specular — small, tight highlight for material depth
        vec3 H = normalize(uKeyDir + V);
        float spec = pow(max(dot(N, H), 0.0), 72.0) * 0.55;
        col += vec3(spec * 0.92, spec * 0.96, spec); // slightly cool-tinted spec

        // Fresnel rim — score-reactive glow (blue or warning orange/red)
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.5);
        col += uRimCol * fresnel * uRimIntensity * 0.50;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: false,
    side: THREE.FrontSide,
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

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / drawH, 0.1, 100);
      camera.position.set(0, 0, 7.4);
      camera.lookAt(0, 0, 0);

      // Start rendering immediately (clean white stage) while the model loads.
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
            // Score-reactive rim intensity: calmer at low score, vivid at high
            shellRef.current.uniforms.uRimIntensity.value = 0.5 + s * 0.5;
            (shellRef.current.uniforms.uRimCol.value as THREE.Color).setHex(
              L.warning ? COL.warnRim : COL.rimCore,
            );
          }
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
      const { overall, girth } = morphSilhouette(geo, body);

      const shell = track(makeShellMaterial());
      shellRef.current = shell;
      const bodyMesh = new THREE.Mesh(geo, shell);

      const group = new THREE.Group();
      group.add(bodyMesh);

      // ── Ground shadow — soft radial gradient circle beneath the feet ──
      // Grounds the figure on the white stage; does not rotate (circular, Y-flat).
      const shadowGeo = track(new THREE.CircleGeometry(0.44, 48));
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
    return <DigitalTwinBody score={score} warning={warning} body={body} />;
  }

  return (
    <View style={{ width: "100%" }}>
      <GestureDetector gesture={pan}>
        <View
          style={[
            styles.stage,
            { height, backgroundColor: STAGE_HEX, borderColor: c.border },
          ]}
        >
          <GLView
            key={`${body?.heightCm ?? "-"}|${body?.weightKg ?? "-"}|${body?.bodyFatPct ?? "-"}|${body?.gender ?? "-"}`}
            style={StyleSheet.absoluteFill}
            onContextCreate={onContextCreate}
          />
          {/* Loading indicator — shown while model loads */}
          {!ready ? (
            <View pointerEvents="none" style={styles.loading}>
              <Feather name="loader" size={16} color={c.tertiary} />
              <Text style={[styles.loadingText, { color: c.secondary }]}>
                Zwilling wird geladen …
              </Text>
            </View>
          ) : null}
          {/* Drag-to-rotate hint pill — always visible (Apple SF-style) */}
          <View
            pointerEvents="none"
            style={[styles.hint, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <Feather name="rotate-cw" size={12} color={c.secondary} />
            <Text style={[styles.hintText, { color: c.secondary }]}>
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
    bottom: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  hintText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },
});
