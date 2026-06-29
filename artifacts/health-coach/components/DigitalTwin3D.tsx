// FoodLoop — Digital Twin 3D (real WebGL body).
//
// A real, finger-rotatable, semi-transparent glowing human body rendered with
// expo-gl + three. SCOPED blue-glow override (twin screen only) — the rest of
// the app stays strict monochrome; all blue/orange tokens are LOCAL to this
// file and constants/colors.ts is never touched.
//
// This component only VISUALIZES the Biological Score / pillar scores / live
// signals — it NEVER recomputes the score.
//
// Behaviour:
//  - Body built from grouped primitive meshes per zone (head / chest / abdomen /
//    arms / legs) so each zone glows + raycast-taps independently.
//  - Fresnel rim-glow ShaderMaterial → translucent "x-ray" look, additive blend.
//  - Score → overall glow + breathing rate; each pillar → its zone's intensity;
//    limiting pillar gets an orange accent; weak/overloaded zones warning-pulse.
//  - Pan = free finger rotation (Y free + inertia, X clamped + snaps upright).
//  - Tap = raycast a zone → onSelectZone(pillar); a callout is rendered.
//  - Reduced-motion aware; graceful fallback to the SVG figure if GL fails.

import { Feather } from "@expo/vector-icons";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { Renderer } from "expo-three";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import * as THREE from "three";

import { DigitalTwinFigure } from "@/components/DigitalTwinFigure";
import { tapFeedback } from "@/components/ui";
import type { PillarKey } from "@/lib/types";

export type TwinZoneDetail = {
  pillar: PillarKey;
  label: string;
  score: number;
  state: string;
  influence: string;
  action: string;
  route?: string;
};

type Props = {
  score: number;
  pillarScores: Record<PillarKey, number>;
  limitingPillar?: PillarKey | null;
  /** When true (e.g. status "Overloaded"), the body warning-pulses. */
  warning?: boolean;
  /** Per-pillar detail used to render the tap callout. */
  zones?: Record<PillarKey, TwinZoneDetail>;
  height?: number;
};

// ── Local, twin-only palette (scoped override — NOT in constants/colors.ts) ──
const COL = {
  bg: 0x05080f,
  blueCore: 0x1a4f9e,
  blueRim: 0x9fd4ff,
  orangeCore: 0x7a3a12,
  orangeRim: 0xffb27a,
  particle: 0x7fb6ff,
};

const PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

// Maps a tappable mesh zone onto its pillar.
const ZONE_PILLAR: Record<string, PillarKey> = {
  head: "mind",
  chest: "recover",
  abdomen: "fuel",
  arms: "move",
  legs: "move",
};

function makeGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(COL.blueCore) },
      uRim: { value: new THREE.Color(COL.blueRim) },
      uPower: { value: 2.3 },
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
        vec3 v = normalize(-vP);
        float f = pow(1.0 - max(dot(normalize(vN), v), 0.0), uPower);
        vec3 col = mix(uCore, uRim, f) * uIntensity;
        float a = clamp(0.10 + f * 0.85, 0.0, 1.0);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

type Mat = THREE.ShaderMaterial;

export function DigitalTwin3D({
  score,
  pillarScores,
  limitingPillar = null,
  warning = false,
  zones,
  height = 440,
}: Props) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<PillarKey | null>(null);

  // Live prop mirror for the imperative render loop (avoids GL teardown on
  // every React re-render).
  const live = useRef({ score, pillarScores, limitingPillar, warning, reducedMotion, selected });
  useEffect(() => {
    live.current = { score, pillarScores, limitingPillar, warning, reducedMotion, selected };
  }, [score, pillarScores, limitingPillar, warning, reducedMotion, selected]);

  // Rotation / inertia state.
  const rotY = useRef(0);
  const rotX = useRef(0);
  const vel = useRef(0);
  const dragging = useRef(false);
  const dragStart = useRef({ y: 0, x: 0 });
  const lastDx = useRef(0);

  // Layout size (CSS px) for raycasting NDC conversion.
  const layout = useRef({ w: 1, h: 1 });

  // three refs for raycasting + cleanup.
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const rafRef = useRef<number | null>(null);
  const matsRef = useRef<Record<PillarKey, Mat> | null>(null);
  const raycaster = useRef(new THREE.Raycaster());
  const rendererRef = useRef<Renderer | null>(null);
  const disposables = useRef<{ geos: THREE.BufferGeometry[]; mats: THREE.Material[] }>({
    geos: [],
    mats: [],
  });

  useEffect(() => {
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      for (const g of disposables.current.geos) g.dispose();
      for (const m of disposables.current.mats) m.dispose();
      disposables.current = { geos: [], mats: [] };
      rendererRef.current?.dispose?.();
      rendererRef.current = null;
      sceneRef.current = null;
      bodyRef.current = null;
    };
  }, []);

  const selectFromPoint = (px: number, py: number) => {
    const cam = cameraRef.current;
    const body = bodyRef.current;
    if (!cam || !body) return;
    const ndc = new THREE.Vector2(
      (px / layout.current.w) * 2 - 1,
      -(py / layout.current.h) * 2 + 1,
    );
    raycaster.current.setFromCamera(ndc, cam);
    const hits = raycaster.current.intersectObjects(body.children, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData?.zone) o = o.parent;
      const zone = o?.userData?.zone as string | undefined;
      if (zone && ZONE_PILLAR[zone]) {
        const pillar = ZONE_PILLAR[zone];
        tapFeedback();
        setSelected((prev) => (prev === pillar ? null : pillar));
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
      dragStart.current = { y: rotY.current, x: rotX.current };
    })
    .onUpdate((e) => {
      const dy = e.translationX * 0.01;
      vel.current = dy - lastDx.current;
      lastDx.current = dy;
      rotY.current = dragStart.current.y + dy;
      rotX.current = Math.max(-0.5, Math.min(0.5, dragStart.current.x + e.translationY * 0.006));
    })
    .onFinalize(() => {
      dragging.current = false;
    });

  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDistance(12)
    .onEnd((e) => {
      selectFromPoint(e.x, e.y);
    });

  const gesture = Gesture.Race(pan, tap);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    try {
      // Guard against a re-created context starting a duplicate loop.
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      disposables.current = { geos: [], mats: [] };
      const track = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => {
        if (x instanceof THREE.BufferGeometry) disposables.current.geos.push(x);
        else disposables.current.mats.push(x);
        return x;
      };

      const width = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;

      const renderer = new Renderer({ gl });
      rendererRef.current = renderer;
      renderer.setSize(width, h);
      renderer.setClearColor(COL.bg, 1);

      const scene = new THREE.Scene();
      sceneRef.current = scene;
      const camera = new THREE.PerspectiveCamera(40, width / h, 0.1, 100);
      camera.position.set(0, 0.1, 7.4);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      scene.add(new THREE.AmbientLight(0x4a78c8, 0.5));
      const key = new THREE.PointLight(0x9fd4ff, 1.1);
      key.position.set(4, 5, 6);
      scene.add(key);

      // Radial navy backdrop glow.
      const bg = new THREE.Mesh(
        track(new THREE.PlaneGeometry(30, 30)),
        track(new THREE.ShaderMaterial({
          uniforms: { uInner: { value: new THREE.Color(0x12305c) }, uOuter: { value: new THREE.Color(COL.bg) } },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `
            uniform vec3 uInner; uniform vec3 uOuter; varying vec2 vUv;
            void main(){ float d=distance(vUv, vec2(0.5,0.55)); float g=smoothstep(0.62,0.05,d);
              gl_FragColor=vec4(mix(uOuter,uInner,g),1.0); }
          `,
          depthWrite: false,
          depthTest: false,
        })),
      );
      bg.position.set(0, 0, -6);
      bg.renderOrder = -1;
      scene.add(bg);

      // ── Materials (one per pillar so each zone glows independently) ──
      const mats: Record<PillarKey, Mat> = {
        recover: track(makeGlowMaterial()),
        move: track(makeGlowMaterial()),
        fuel: track(makeGlowMaterial()),
        mind: track(makeGlowMaterial()),
      };
      matsRef.current = mats;
      const neckMat = track(makeGlowMaterial());
      neckMat.uniforms.uIntensity.value = 0.55;

      // ── Body (grouped primitive meshes per zone) ──
      const body = new THREE.Group();
      bodyRef.current = body;

      const addMesh = (
        geo: THREE.BufferGeometry,
        mat: Mat,
        pos: [number, number, number],
        zone: string | null,
        opts?: { rotZ?: number; scale?: [number, number, number] },
      ) => {
        const m = new THREE.Mesh(track(geo), mat);
        m.position.set(pos[0], pos[1], pos[2]);
        if (opts?.rotZ) m.rotation.z = opts.rotZ;
        if (opts?.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
        if (zone) m.userData.zone = zone;
        body.add(m);
        return m;
      };

      // Head (mind)
      addMesh(new THREE.SphereGeometry(0.4, 28, 24), mats.mind, [0, 1.55, 0], "head", {
        scale: [1, 1.15, 1],
      });
      // Neck (neutral)
      addMesh(new THREE.CapsuleGeometry(0.14, 0.16, 6, 14), neckMat, [0, 1.18, 0], null);

      // Chest + shoulders (recover)
      addMesh(new THREE.CylinderGeometry(0.5, 0.4, 0.75, 26), mats.recover, [0, 0.72, 0], "chest", {
        scale: [1, 1, 0.62],
      });
      addMesh(new THREE.SphereGeometry(0.22, 18, 16), mats.recover, [-0.46, 1.02, 0], "chest");
      addMesh(new THREE.SphereGeometry(0.22, 18, 16), mats.recover, [0.46, 1.02, 0], "chest");

      // Abdomen + pelvis (fuel)
      addMesh(new THREE.CylinderGeometry(0.4, 0.34, 0.62, 24), mats.fuel, [0, 0.1, 0], "abdomen", {
        scale: [1, 1, 0.6],
      });
      addMesh(new THREE.CylinderGeometry(0.4, 0.3, 0.34, 22), mats.fuel, [0, -0.32, 0], "abdomen", {
        scale: [1, 1, 0.6],
      });

      // Arms (move) — upper + fore + hand each side
      for (const side of [-1, 1] as const) {
        addMesh(new THREE.CapsuleGeometry(0.13, 0.55, 6, 14), mats.move, [side * 0.56, 0.62, 0], "arms", {
          rotZ: side * 0.1,
        });
        addMesh(new THREE.CapsuleGeometry(0.11, 0.55, 6, 14), mats.move, [side * 0.63, 0.02, 0], "arms", {
          rotZ: side * 0.05,
        });
        addMesh(new THREE.SphereGeometry(0.12, 14, 12), mats.move, [side * 0.65, -0.32, 0], "arms");
      }

      // Legs (move) — thigh + shin + foot each side
      for (const side of [-1, 1] as const) {
        addMesh(new THREE.CapsuleGeometry(0.17, 0.7, 6, 14), mats.move, [side * 0.22, -0.85, 0], "legs");
        addMesh(new THREE.CapsuleGeometry(0.14, 0.7, 6, 14), mats.move, [side * 0.24, -1.55, 0], "legs");
        addMesh(new THREE.SphereGeometry(0.14, 14, 12), mats.move, [side * 0.24, -1.92, 0.05], "legs", {
          scale: [1, 0.7, 1.7],
        });
      }

      scene.add(body);

      // ── Particle field ──
      const pCount = Platform.OS === "web" ? 90 : 140;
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
        track(new THREE.PointsMaterial({
          color: COL.particle,
          size: 0.045,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        })),
      );
      scene.add(particles);

      const clock = new THREE.Clock();
      const render = () => {
        rafRef.current = requestAnimationFrame(render);
        const t = clock.getElapsedTime();
        const L = live.current;
        const rm = L.reducedMotion;
        const s = L.score / 100;

        // Inertia + idle auto-rotation + snap-upright tilt.
        if (!dragging.current) {
          rotY.current += vel.current;
          vel.current *= 0.94;
          if (Math.abs(vel.current) < 0.0004) {
            vel.current = 0;
            if (!rm) rotY.current += 0.0016; // gentle idle spin
          }
          rotX.current += (0 - rotX.current) * 0.08; // ease back upright
        }
        body.rotation.y = rotY.current;
        body.rotation.x = rotX.current;

        // Breathing — rate scales gently with score.
        const breathe = rm ? 1 : 1 + Math.sin(t * (1.0 + s * 0.5)) * 0.018;
        body.scale.setScalar(breathe);

        // Per-pillar glow from each pillar score (+ limiting accent + warnings).
        for (const pk of PILLARS) {
          const mat = mats[pk];
          const pv = (L.pillarScores[pk] ?? 60) / 100;
          let intensity = 0.45 + pv * 0.95;
          const isLimiting = L.limitingPillar === pk;
          const weak = pv < 0.45;
          if (isLimiting) {
            (mat.uniforms.uCore.value as THREE.Color).setHex(COL.orangeCore);
            (mat.uniforms.uRim.value as THREE.Color).setHex(COL.orangeRim);
          } else {
            (mat.uniforms.uCore.value as THREE.Color).setHex(COL.blueCore);
            (mat.uniforms.uRim.value as THREE.Color).setHex(COL.blueRim);
          }
          if (!rm && (isLimiting || weak || L.warning)) {
            const speed = weak ? 4.2 : 2.6;
            intensity += (Math.sin(t * speed) * 0.5 + 0.5) * (weak ? 0.5 : 0.3);
          }
          if (L.selected === pk) intensity += 0.5; // selected-zone boost
          mat.uniforms.uIntensity.value = intensity;
        }
        neckMat.uniforms.uIntensity.value = 0.5 + s * 0.3;

        if (!rm) {
          particles.rotation.y = t * 0.05;
          particles.position.y = Math.sin(t * 0.3) * 0.1;
        }

        renderer.render(scene, camera);
        gl.endFrameEXP();
      };
      render();
    } catch (err) {
      console.warn("[DigitalTwin3D] GL init failed, falling back:", err);
      setFailed(true);
    }
  };

  if (failed) {
    return <DigitalTwinFigure score={score} pillarScores={pillarScores} compact={false} />;
  }

  const detail = selected && zones ? zones[selected] : null;

  return (
    <View style={{ width: "100%" }}>
      <GestureDetector gesture={gesture}>
        <View
          style={[styles.stage, { height }]}
          onLayout={(e) => {
            layout.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
          }}
        >
          <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
          <View pointerEvents="none" style={styles.hint}>
            <Feather name="rotate-cw" size={12} color="rgba(159,212,255,0.7)" />
            <Text style={styles.hintText}>Ziehen zum Drehen · tippen für Details</Text>
          </View>
        </View>
      </GestureDetector>

      {detail ? (
        <View style={styles.callout}>
          <View style={styles.calloutHead}>
            <Text style={styles.calloutTitle}>{detail.label}</Text>
            <View style={styles.calloutScorePill}>
              <Text style={styles.calloutScore}>{Math.round(detail.score)}</Text>
            </View>
            <Pressable hitSlop={10} onPress={() => setSelected(null)} style={styles.calloutClose}>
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
  hintText: { color: "rgba(159,212,255,0.7)", fontFamily: "Inter_500Medium", fontSize: 11 },
  callout: {
    marginTop: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#0a1830",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(159,212,255,0.25)",
  },
  calloutHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  calloutTitle: { color: "#eaf2ff", fontFamily: "Inter_700Bold", fontSize: 16, flex: 1 },
  calloutScorePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(159,212,255,0.15)",
  },
  calloutScore: { color: "#9fd4ff", fontFamily: "Inter_700Bold", fontSize: 14 },
  calloutClose: { padding: 2 },
  calloutState: { color: "#9fd4ff", fontFamily: "Inter_600SemiBold", fontSize: 12, marginTop: 10 },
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
