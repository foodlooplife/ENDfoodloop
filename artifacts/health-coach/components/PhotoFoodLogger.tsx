// FoodLoop Photo-AI Logging — multi-shot + voice context + explanation flow.
//
// Full-screen camera overlay that captures up to 5 JPEGs of the SAME meal from
// different angles, lets the user add a free-text / dictated description of
// hidden ingredients, then sends everything to the server's
// /nutrition/photo-analyze endpoint (GPT-4o vision) and presents the identified
// foods in a review sheet. Each item can be logged individually.
//
// Flow:
//   viewfinder → capture → multi (thumbnail strip + actions)
//     → context (description + voice) → analyzing → review
//
// Degrades cleanly:
//   - Web: image file-picker (no live viewfinder, camera APIs unavailable)
//   - Permission denied: request / settings flow
//   - No auth token: informational message (sign-in required)
//   - AI unavailable / network error: clear error state with retry

import { Feather } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type CameraView as CameraViewType,
} from "expo-camera";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { ConfidenceMeter, ErrorState, tapFeedback, withAlpha } from "@/components/ui";
import { FUEL_ACCENT } from "@/constants/fuelAccent";
import { scaleExternalFood } from "@/lib/barcodeLog";
import {
  BARCODE_ENTRY_COPY,
  isValidBarcode,
  nextBarcodeStatus,
  sanitizeBarcodeInput,
} from "@/lib/barcodeEntry";
import { useColors } from "@/hooks/useColors";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import {
  analyzePhoto,
  lookupBarcode,
  type ExternalFood,
  type PhotoFood,
} from "@/lib/nutrition";

// ─── Voice transcription helper ───────────────────────────────────────────────

async function transcribeAudio(
  fileUri: string,
  authToken: string,
): Promise<string | null> {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  const url = domain
    ? `https://${domain}/api/nutrition/transcribe`
    : "/api/nutrition/transcribe";
  try {
    const form = new FormData();
    form.append("audio", {
      uri: fileUri,
      name: "recording.m4a",
      type: "audio/m4a",
    } as unknown as Blob);
    const resp = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` },
      body: form,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { text?: string };
    return typeof json.text === "string" ? json.text.trim() : null;
  } catch {
    return null;
  }
}

// ─── Constants ──────────────────────────────────────────────────────────────

const MAX_SHOTS = 5;

const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e"] as const;

const HOW_TO_STEPS: { title: string; body: string }[] = [
  {
    title: "Hauptfoto von oben",
    body: "Mach zuerst eine Übersicht des ganzen Tellers — gerade von oben.",
  },
  {
    title: "Seitenaufnahme",
    body: "Ein Foto von der Seite hilft der KI, Tiefe und Volumen zu schätzen.",
  },
  {
    title: "Nahaufnahme",
    body: "Zoome auf Zutaten, die schwer zu erkennen sind.",
  },
  {
    title: "Beschreiben (optional)",
    body: "Tippe ein, was man nicht sieht — Soßen, Dressings, versteckte Zutaten.",
  },
];

const dataUri = (base64: string) => `data:image/jpeg;base64,${base64}`;

function formatElapsed(ms: number): string {
  const secs = Math.floor(ms / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Phase =
  | "viewfinder"   // camera live view, waiting for capture
  | "multi"        // captured shots strip, add/remove/continue
  | "context"      // description + voice input before analysis
  | "analyzing"    // images sent, waiting for AI response
  | "review"       // AI returned results, user can log individual items
  | "error"        // something went wrong
  | "unavailable"; // AI not configured or no auth

/** Which capture mode the unified viewfinder is in. */
type Mode = "photo" | "barcode";

/** Sub-state of the live barcode flow (only relevant when mode === "barcode"). */
type BarcodeStatus = "scanning" | "looking" | "review" | "notfound" | "error";

/** How the user dials in the portion for a scanned product. */
type PortionMode = "quickselect" | "gram" | "multiplier";

// Gram bounds for a scanned product (1 g – 2 kg keeps the log sane).
const BARCODE_MIN_G = 1;
const BARCODE_MAX_G = 2000;

/** Format a gram-derived multiplier as "1.5×" (trailing zeros trimmed). */
function multiplierLabel(grams: number): string {
  return `${(grams / 100).toFixed(2).replace(/\.?0+$/, "")}×`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function PhotoFoodLogger({
  onClose,
  onLog,
  onLogBarcode,
  authToken,
}: {
  onClose: () => void;
  /** Called for each food item the user confirms, with the captured photo data URIs. */
  onLog: (food: PhotoFood, photoUris: string[]) => void;
  /** Called when the user confirms a scanned product (already portion-scaled). */
  onLogBarcode?: (food: ExternalFood, grams: number) => void;
  /** Clerk session token. Required for the server endpoint. */
  authToken: string | null;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [permission, requestPermission] = useCameraPermissions();
  const camRef = useRef<CameraViewType>(null);
  const descRef = useRef<TextInput>(null);

  const [phase, setPhase] = useState<Phase>("viewfinder");
  const [shots, setShots] = useState<string[]>([]); // base64 JPEGs (no prefix)
  const [description, setDescription] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);

  // ── Unified capture mode (KI-Analyse ↔ Barcode) ──────────────────────────
  const [mode, setMode] = useState<Mode>("photo");
  const [barcodeStatus, setBarcodeStatus] = useState<BarcodeStatus>("scanning");
  const [barcodeFood, setBarcodeFood] = useState<ExternalFood | null>(null);
  // Portion is tracked as ABSOLUTE grams (the log always stores grams + macros,
  // never a raw multiplier). Three UI modes just dial this one number in.
  const [barcodeGrams, setBarcodeGrams] = useState(100);
  const [portionMode, setPortionMode] = useState<PortionMode>("multiplier");
  // Text buffer for the gram TextInput (lets the field be briefly empty).
  const [gramInput, setGramInput] = useState("100");
  const [barcodeLogged, setBarcodeLogged] = useState(false);
  // Product image can 404 / be malformed — hide it gracefully on load error.
  const [barcodeImageError, setBarcodeImageError] = useState(false);
  // Guards against the same live barcode firing onBarcodeScanned repeatedly.
  const barcodeHandled = useRef(false);
  // Manual barcode entry state (fallback for web + unreadable barcodes)
  const [manualBarcodeOpen, setManualBarcodeOpen] = useState(false);
  const [manualBarcodeInput, setManualBarcodeInput] = useState("");
  // Last code submitted for lookup — lets a failed lookup be retried with one tap.
  const [lastBarcodeCode, setLastBarcodeCode] = useState("");

  const [foods, setFoods] = useState<PhotoFood[]>([]);
  const [logged, setLogged] = useState<Set<number>>(new Set());
  // Per-item portion multiplier (1 = AI estimate). Keyed by index.
  const [portions, setPortions] = useState<Record<number, number>>({});
  // Per-item gram text buffer for the direct gram TextInput in the review sheet.
  // Empty string = unset (display is derived from portions[i]).
  const [gramInputs, setGramInputs] = useState<Record<number, string>>({});

  const portionOf = (i: number) => portions[i] ?? 1;
  // Grams = multiplier × 100 (1× ≙ 100 g — consistent with the barcode flow).
  const gramsOf = (i: number) => Math.round(portionOf(i) * 100);

  const PHOTO_MIN_G = 1;
  const PHOTO_MAX_G = 1000;

  // Voice recording state
  type VoiceState = "idle" | "recording" | "transcribing" | "error";
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const voice = useVoiceRecorder();

  const adjustPortion = (i: number, delta: number) => {
    tapFeedback();
    setPortions((prev) => {
      const next = Math.round(((prev[i] ?? 1) + delta) * 100) / 100;
      return { ...prev, [i]: Math.min(10, Math.max(0.25, next)) };
    });
    // Clear the gram buffer so the displayed value re-derives from the new multiplier.
    setGramInputs((prev) => {
      const next = { ...prev };
      delete next[i];
      return next;
    });
  };

  // Live-edit the per-item gram field; keep the buffer even while briefly empty.
  const onItemGramChange = (i: number, text: string) => {
    const cleaned = text.replace(/[^\d]/g, "").slice(0, 4);
    setGramInputs((prev) => ({ ...prev, [i]: cleaned }));
    const n = parseInt(cleaned, 10);
    if (Number.isFinite(n) && n >= PHOTO_MIN_G) {
      const mult = Math.min(10, Math.max(0.25, Math.round((n / 100) * 100) / 100));
      setPortions((prev) => ({ ...prev, [i]: mult }));
    }
  };

  // On blur, snap an empty / out-of-range gram field back to the committed value.
  const onItemGramBlur = (i: number) => {
    const text = gramInputs[i] ?? "";
    const n = parseInt(text, 10);
    if (!Number.isFinite(n) || n < PHOTO_MIN_G) {
      setGramInputs((prev) => {
        const next = { ...prev };
        delete next[i];
        return next;
      });
    } else {
      const clamped = Math.min(PHOTO_MAX_G, Math.max(PHOTO_MIN_G, n));
      const mult = Math.min(10, Math.max(0.25, Math.round((clamped / 100) * 100) / 100));
      setPortions((prev) => ({ ...prev, [i]: mult }));
      setGramInputs((prev) => ({ ...prev, [i]: String(Math.round(mult * 100)) }));
    }
  };

  // Scale an item's macros by its current multiplier (rounded to whole units).
  const scaledFood = (f: PhotoFood, mult: number): PhotoFood => ({
    ...f,
    calories: Math.round(f.calories * mult),
    protein: Math.round(f.protein * mult),
    carbs: Math.round(f.carbs * mult),
    fat: Math.round(f.fat * mult),
    fiber: Math.round(f.fiber * mult),
  });

  // ── Barcode mode ───────────────────────────────────────────────────────────

  // Commit a new absolute gram amount, clamped and mirrored into the text field.
  const setGrams = (grams: number) => {
    const clamped = Math.min(BARCODE_MAX_G, Math.max(BARCODE_MIN_G, Math.round(grams)));
    setBarcodeGrams(clamped);
    setGramInput(String(clamped));
  };

  // Multiplier stepper: ±0.25× ≙ ±25 g, clamped to 0.25×–10× (25 g–1000 g).
  const adjustBarcodeMultiplier = (delta: number) => {
    tapFeedback();
    const mult = barcodeGrams / 100;
    const next = Math.min(10, Math.max(0.25, Math.round((mult + delta) * 100) / 100));
    setGrams(next * 100);
  };

  // Gram stepper: ±10 g.
  const adjustBarcodeGrams = (delta: number) => {
    tapFeedback();
    setGrams(barcodeGrams + delta);
  };

  // Live-edit the gram field; keep the buffer even while briefly empty.
  const onGramInputChange = (t: string) => {
    const cleaned = t.replace(/[^\d]/g, "").slice(0, 4);
    setGramInput(cleaned);
    const n = parseInt(cleaned, 10);
    if (Number.isFinite(n) && n >= BARCODE_MIN_G) {
      setBarcodeGrams(Math.min(BARCODE_MAX_G, n));
    }
  };

  // On blur, snap an empty / invalid field back to the committed gram amount.
  const onGramInputBlur = () => {
    const n = parseInt(gramInput, 10);
    if (!Number.isFinite(n) || n < BARCODE_MIN_G) setGramInput(String(barcodeGrams));
    else setGrams(n);
  };

  // Tap a "Stück"/serving chip — jumps straight to that gram amount.
  const selectServingUnit = (grams: number) => {
    tapFeedback();
    setGrams(grams);
  };

  // Switching mode NEVER resets the gram amount (task contract).
  const switchPortionMode = (next: PortionMode) => {
    if (next === portionMode) return;
    tapFeedback();
    setPortionMode(next);
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    tapFeedback();
    setMode(next);
    // Re-arm the barcode scanner whenever we (re)enter barcode mode.
    barcodeHandled.current = false;
    setBarcodeStatus("scanning");
    setBarcodeFood(null);
    setBarcodeLogged(false);
    setBarcodeImageError(false);
  };

  // Choose the default mode + starting grams for a freshly resolved product:
  // "Stück" (first serving unit) when the product has parseable units, else the
  // multiplier mode at the 100 g reference serving.
  const primeBarcodeFood = (food: ExternalFood) => {
    const units = food.servingUnits ?? [];
    if (units.length > 0) {
      setPortionMode("quickselect");
      const g = units[0]!.grams;
      setBarcodeGrams(g);
      setGramInput(String(g));
    } else {
      setPortionMode("multiplier");
      setBarcodeGrams(100);
      setGramInput("100");
    }
  };

  const doBarcodeLookup = async (code: string) => {
    setLastBarcodeCode(code);
    setBarcodeStatus("looking");
    const res = await lookupBarcode(code);
    if (res.status === "found") {
      setBarcodeFood(res.food);
      setBarcodeImageError(false);
      primeBarcodeFood(res.food);
      setBarcodeLogged(false);
    }
    setBarcodeStatus(nextBarcodeStatus(res));
  };

  // Re-run the SAME lookup after a failed (notfound/error) attempt — no re-typing.
  const retryBarcodeLookup = () => {
    if (!isValidBarcode(lastBarcodeCode)) return;
    tapFeedback();
    barcodeHandled.current = true;
    void doBarcodeLookup(lastBarcodeCode);
  };

  const onBarcode = (r: BarcodeScanningResult) => {
    if (mode !== "barcode" || barcodeHandled.current) return;
    const code = r.data?.trim();
    if (!code || !/^\d{6,14}$/.test(code)) return;
    barcodeHandled.current = true;
    tapFeedback();
    void doBarcodeLookup(code);
  };

  const rescanBarcode = () => {
    tapFeedback();
    barcodeHandled.current = false;
    setBarcodeFood(null);
    setBarcodeLogged(false);
    setBarcodeImageError(false);
    setBarcodeStatus("scanning");
  };

  const openManualBarcode = () => {
    tapFeedback();
    setManualBarcodeInput("");
    setManualBarcodeOpen(true);
  };

  const closeManualBarcode = () => {
    tapFeedback();
    setManualBarcodeOpen(false);
    setManualBarcodeInput("");
  };

  const submitManualBarcode = () => {
    const code = manualBarcodeInput.trim();
    if (!isValidBarcode(code)) return;
    tapFeedback();
    setManualBarcodeOpen(false);
    setManualBarcodeInput("");
    barcodeHandled.current = true;
    void doBarcodeLookup(code);
  };

  const logBarcodeItem = () => {
    if (!barcodeFood) return;
    tapFeedback();
    // The log always stores absolute grams + computed macros — never the raw
    // multiplier: barcodeGrams / 100 scales the per-100 g reference serving.
    onLogBarcode?.(scaleExternalFood(barcodeFood, barcodeGrams / 100), barcodeGrams);
    setBarcodeLogged(true);
  };

  // ── Capture ────────────────────────────────────────────────────────────────

  const capture = async () => {
    if (!authToken) { setPhase("unavailable"); return; }
    if (shots.length >= MAX_SHOTS) { setPhase("multi"); return; }
    tapFeedback();
    try {
      const pic = await camRef.current!.takePictureAsync({
        base64: true,
        quality: 0.5,   // JPEG 50% — enough for GPT-4o "low" detail
        skipProcessing: true,
      });
      if (!pic?.base64) { setPhase("error"); return; }
      setShots((prev) => [...prev, pic.base64!]);
      setPhase("multi");
    } catch {
      setPhase("error");
    }
  };

  const removeShotAt = (i: number) => {
    tapFeedback();
    setShots((prev) => {
      const next = prev.filter((_, idx) => idx !== i);
      if (next.length === 0) setPhase("viewfinder");
      return next;
    });
  };

  // ── Analyze ──────────────────────────────────────────────────────────────

  const analyze = async () => {
    if (!authToken) { setPhase("unavailable"); return; }
    if (shots.length === 0) { setPhase("viewfinder"); return; }
    tapFeedback();
    setPhase("analyzing");
    setLogged(new Set());

    const result = await analyzePhoto(shots, authToken, description);
    if (result.status === "ok") {
      setFoods(result.foods);
      setGramInputs({});
      setPhase("review");
    } else if (result.status === "unavailable") {
      setPhase("unavailable");
    } else {
      setPhase("error");
    }
  };

  // The captured shots become the photo thumbnails shown in the Fuel Verlauf.
  const shotUris = () => shots.map(dataUri);

  const logItem = (i: number) => {
    tapFeedback();
    onLog(scaledFood(foods[i], portionOf(i)), shotUris());
    setLogged((prev) => new Set([...prev, i]));
  };

  const logAll = () => {
    const uris = shotUris();
    foods.forEach((f, i) => {
      if (!logged.has(i)) onLog(scaledFood(f, portionOf(i)), uris);
    });
    setLogged(new Set(foods.map((_, i) => i)));
  };

  const retry = () => {
    setPhase("viewfinder");
    setShots([]);
    setDescription("");
    setFoods([]);
    setLogged(new Set());
    setPortions({});
    setGramInputs({});
  };

  const handleMicPress = async () => {
    tapFeedback();

    if (voiceState === "recording") {
      setVoiceState("transcribing");
      const result = await voice.stopRecording();
      if (!result || !authToken) {
        setVoiceState("idle");
        return;
      }
      const text = await transcribeAudio(result.uri, authToken);
      if (text) {
        setDescription((prev) =>
          prev ? `${prev.trimEnd()} ${text}` : text,
        );
        setVoiceState("idle");
      } else {
        setVoiceState("error");
      }
      return;
    }

    if (voiceState === "error") {
      setVoiceState("idle");
      return;
    }

    if (voice.permissionGranted === false) {
      setVoiceState("error");
      return;
    }

    const started = await voice.startRecording();
    if (!started) {
      setVoiceState("error");
    } else {
      setVoiceState("recording");
    }
  };

  // ── Web fallback ──────────────────────────────────────────────────────────

  if (Platform.OS === "web") {
    // Barcode review card (reused for web too)
    if (barcodeStatus === "review" && barcodeFood) {
      return (
        <View style={[styles.fill, { backgroundColor: c.background }]}>
          <CloseBar onClose={onClose} title="Gescanntes Produkt" light={false} c={c} />
          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
            <Text style={[styles.hint, { color: c.tertiary }]}>
              Echte Nährwerte aus Open Food Facts — passe die Menge an und tippe auf „+" um es zu loggen.
            </Text>
            <BarcodeReviewCard
              c={c}
              food={barcodeFood}
              grams={barcodeGrams}
              mode={portionMode}
              logged={barcodeLogged}
              imageError={barcodeImageError}
              gramInput={gramInput}
              onLog={logBarcodeItem}
              onImageError={() => setBarcodeImageError(true)}
              onSetMode={switchPortionMode}
              onSelectUnit={selectServingUnit}
              onAdjustMultiplier={adjustBarcodeMultiplier}
              onAdjustGrams={adjustBarcodeGrams}
              onGramInputChange={onGramInputChange}
              onGramInputBlur={onGramInputBlur}
            />
            <Pressable onPress={() => { rescanBarcode(); }} style={({ pressed }) => [styles.secondaryBtn, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
              <Feather name="hash" size={14} color={c.ink} />
              <Text style={[styles.secondaryBtnText, { color: c.ink }]}>Anderen Barcode eingeben</Text>
            </Pressable>
            {barcodeLogged ? (
              <Pressable onPress={() => { tapFeedback(); onClose(); }} style={({ pressed }) => [styles.primaryBtn, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}>
                <Feather name="check" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Fertig</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      );
    }

    // Manual barcode entry form (default web view)
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Barcode eingeben" light={false} c={c} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={undefined}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.hint, { color: c.tertiary }]}>
              Kamera-Scan ist nur in der App verfügbar. Gib die Ziffern unter dem Barcode ein, um das Produkt in Open Food Facts zu finden.
            </Text>

            <View style={[styles.manualEntryBox, { backgroundColor: c.surface, borderColor: barcodeStatus === "looking" ? c.ink : c.border }]}>
              <Feather name="hash" size={16} color={c.tertiary} />
              <TextInput
                value={manualBarcodeInput}
                onChangeText={(t) => setManualBarcodeInput(sanitizeBarcodeInput(t))}
                placeholder="z. B. 4008400404127"
                placeholderTextColor={c.tertiary}
                keyboardType="number-pad"
                style={[styles.manualEntryInput, { color: c.ink }]}
                autoFocus
                editable={barcodeStatus !== "looking"}
                onSubmitEditing={submitManualBarcode}
                returnKeyType="search"
              />
            </View>

            {barcodeStatus === "looking" ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <ActivityIndicator size="small" color={c.ink} />
                <Text style={[styles.hint, { color: c.tertiary }]}>{BARCODE_ENTRY_COPY.looking}</Text>
              </View>
            ) : barcodeStatus === "notfound" || barcodeStatus === "error" ? (
              <View style={{ gap: 12 }}>
                <Text style={[styles.hint, { color: c.tertiary }]}>
                  {barcodeStatus === "notfound" ? BARCODE_ENTRY_COPY.notfound : BARCODE_ENTRY_COPY.error}
                </Text>
                {isValidBarcode(lastBarcodeCode) ? (
                  <Pressable
                    onPress={retryBarcodeLookup}
                    style={({ pressed }) => [styles.secondaryBtn, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Feather name="refresh-cw" size={14} color={c.ink} />
                    <Text style={[styles.secondaryBtnText, { color: c.ink }]}>Nochmal versuchen</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <Pressable
              onPress={submitManualBarcode}
              disabled={!isValidBarcode(manualBarcodeInput) || barcodeStatus === "looking"}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: c.ink,
                  opacity: !isValidBarcode(manualBarcodeInput) || barcodeStatus === "looking" ? 0.4 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Feather name="search" size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>Produkt suchen</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ── Permission handling ────────────────────────────────────────────────────

  if (!permission) {
    return <View style={[styles.fill, { backgroundColor: "#000" }]}><CloseBar onClose={onClose} title="Foto-Analyse" light c={c} /></View>;
  }

  if (!permission.granted) {
    const blocked = permission.status === "denied" && !permission.canAskAgain;
    return (
      <View style={[styles.fill, { backgroundColor: "#000", justifyContent: "center", padding: 32 }]}>
        <CloseBar onClose={onClose} title="Foto-Analyse" light c={c} />
        <Feather name="camera-off" size={40} color="#fff" style={{ alignSelf: "center", marginBottom: 16 }} />
        <Text style={[styles.permTitle]}>
          {blocked ? "Kamera-Zugriff gesperrt" : "Kamera-Zugriff benötigt"}
        </Text>
        <Text style={styles.permSub}>
          {blocked
            ? "Bitte Kamera-Zugriff in den Einstellungen erlauben."
            : "FoodLoop möchte dein Essen erkennen und automatisch loggen."}
        </Text>
        <Pressable
          onPress={blocked ? () => void Linking.openSettings() : () => void requestPermission()}
          style={[styles.primaryBtn, { backgroundColor: "#fff" }]}
        >
          <Text style={[styles.primaryBtnText, { color: "#000" }]}>
            {blocked ? "Einstellungen öffnen" : "Zugriff erlauben"}
          </Text>
        </Pressable>
      </View>
    );
  }

  // ── Multi-shot panel ───────────────────────────────────────────────────────

  if (phase === "multi") {
    const atMax = shots.length >= MAX_SHOTS;
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Fotos deiner Mahlzeit" light={false} c={c} />
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.counter, { color: c.ink }]}>
            {shots.length} von {MAX_SHOTS} Fotos
          </Text>
          <Text style={[styles.hint, { color: c.tertiary }]}>
            Mehr Fotos aus verschiedenen Perspektiven = genauere Schätzung = bessere Score-Daten.
          </Text>

          <ThumbStrip shots={shots} c={c} onRemove={removeShotAt} size={96} />

          <View style={{ gap: 10, marginTop: 4 }}>
            <Pressable
              onPress={() => { tapFeedback(); setPhase("viewfinder"); }}
              disabled={atMax}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { borderColor: c.borderStrong, opacity: atMax ? 0.4 : pressed ? 0.7 : 1 },
              ]}
            >
              <Feather name="camera" size={15} color={c.ink} />
              <Text style={[styles.secondaryBtnText, { color: c.ink }]}>
                {atMax ? "Maximum erreicht" : "Weiteres Foto"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => removeShotAt(shots.length - 1)}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { borderColor: c.borderStrong, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Feather name="rotate-ccw" size={15} color={c.ink} />
              <Text style={[styles.secondaryBtnText, { color: c.ink }]}>Letztes löschen</Text>
            </Pressable>

            <Pressable
              onPress={() => { tapFeedback(); setPhase("context"); }}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Weiter</Text>
              <Feather name="arrow-right" size={16} color="#fff" />
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ── Context / description screen ──────────────────────────────────────────

  if (phase === "context") {
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Beschreibung hinzufügen" light={false} c={c} />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={{ padding: 20, gap: 16 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <ThumbStrip shots={shots} c={c} size={72} />

            <View style={{ gap: 8 }}>
              <Text style={[styles.fieldLabel, { color: c.ink }]}>
                Was siehst du nicht?
              </Text>
              <View style={[styles.descBox, { backgroundColor: c.surface, borderColor: voiceState === "recording" ? c.ink : c.border }]}>
                <TextInput
                  ref={descRef}
                  value={description}
                  onChangeText={setDescription}
                  placeholder={voiceState === "recording" ? "Aufnahme läuft…" : "z. B. Dressing, Sauce, Öl, Zutaten darunter…"}
                  placeholderTextColor={voiceState === "recording" ? c.secondary : c.tertiary}
                  multiline
                  editable={voiceState === "idle" || voiceState === "error"}
                  style={[styles.descInput, { color: c.ink }]}
                  maxLength={600}
                />
                <Pressable
                  onPress={() => void handleMicPress()}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={voiceState === "recording" ? "Aufnahme stoppen" : "Spracheingabe starten"}
                  disabled={voiceState === "transcribing"}
                  style={({ pressed }) => [
                    styles.voiceBtn,
                    {
                      backgroundColor: voiceState === "recording" ? c.ink : c.surface,
                      borderWidth: 1,
                      borderColor: voiceState === "recording" ? c.ink : c.border,
                      opacity: voiceState === "transcribing" ? 0.5 : pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  {voiceState === "transcribing" ? (
                    <ActivityIndicator size="small" color={c.ink} />
                  ) : (
                    <Feather
                      name={voiceState === "recording" ? "square" : "mic"}
                      size={16}
                      color={voiceState === "recording" ? "#fff" : c.ink}
                    />
                  )}
                </Pressable>
              </View>
              {voiceState === "recording" ? (
                <Text style={[styles.voiceHint, { color: c.secondary }]}>
                  {formatElapsed(voice.elapsedMs)} · Tippe auf das Quadrat zum Stoppen
                </Text>
              ) : voiceState === "transcribing" ? (
                <Text style={[styles.voiceHint, { color: c.tertiary }]}>
                  Transkription läuft…
                </Text>
              ) : voiceState === "error" ? (
                <Text style={[styles.voiceHint, { color: c.tertiary }]}>
                  {voice.permissionGranted === false
                    ? "Mikrofon-Zugriff verweigert. Bitte in den Einstellungen erlauben."
                    : "Transkription fehlgeschlagen. Bitte Text manuell eingeben."}
                </Text>
              ) : null}
            </View>

            <LocalCallout
              c={c}
              icon="info"
              text="Beschreibung hilft der KI versteckte Kalorien zu erkennen — z. B. Öl in der Pfanne, Dressing, Soße oder mehrere Schichten."
            />

            <Pressable
              onPress={() => void analyze()}
              disabled={voiceState === "recording" || voiceState === "transcribing"}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: c.ink,
                  opacity:
                    voiceState === "recording" || voiceState === "transcribing"
                      ? 0.4
                      : pressed
                        ? 0.85
                        : 1,
                  marginTop: 4,
                },
              ]}
            >
              <Feather name="zap" size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>KI analysieren</Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                if (voiceState === "recording") {
                  await voice.cancelRecording();
                  setVoiceState("idle");
                } else if (voiceState === "transcribing") {
                  return;
                }
                tapFeedback();
                setPhase("multi");
              }}
              disabled={voiceState === "transcribing"}
              style={({ pressed }) => [
                styles.linkBtn,
                { opacity: voiceState === "transcribing" ? 0.35 : pressed ? 0.6 : 1 },
              ]}
            >
              <Feather name="arrow-left" size={14} color={c.secondary} />
              <Text style={[styles.linkBtnText, { color: c.secondary }]}>Zurück zu den Fotos</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ── Review sheet ───────────────────────────────────────────────────────────

  if (phase === "review") {
    const hero = foods.length > 0 ? scaledFood(foods[0], portionOf(0)) : null;
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Erkannte Lebensmittel" light={false} c={c} />
        {hero && shots.length > 0 && (
          <View style={styles.detectedHeroWrap}>
            <Image source={{ uri: dataUri(shots[0]) }} style={styles.detectedHeroImg} />
            <View style={styles.detectedHeroScrim} />
            <View style={styles.detectedCard}>
              <Text style={styles.detectedLabel}>DETECTED FOOD</Text>
              <Text style={styles.detectedName}>{hero.name}</Text>
              <Text style={styles.detectedKcal}>{hero.calories} kcal</Text>
              <View style={styles.detectedMacroRow}>
                <View style={styles.detectedMacroChip}>
                  <View style={[styles.detectedMacroDot, { backgroundColor: FUEL_ACCENT.green }]} />
                  <Text style={styles.detectedMacroTxt}>Protein {hero.protein}g</Text>
                </View>
                <View style={styles.detectedMacroChip}>
                  <View style={[styles.detectedMacroDot, { backgroundColor: FUEL_ACCENT.orange }]} />
                  <Text style={styles.detectedMacroTxt}>Carbs {hero.carbs}g</Text>
                </View>
                <View style={styles.detectedMacroChip}>
                  <View style={[styles.detectedMacroDot, { backgroundColor: FUEL_ACCENT.purple }]} />
                  <Text style={styles.detectedMacroTxt}>Fats {hero.fat}g</Text>
                </View>
              </View>
            </View>
          </View>
        )}
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
          {foods.length === 0 ? (
            <View style={styles.center}>
              <Feather name="search" size={36} color={c.tertiary} style={{ marginBottom: 12 }} />
              <Text style={[styles.msg, { color: c.ink }]}>Kein Essen erkannt</Text>
              <Text style={[styles.sub, { color: c.tertiary }]}>
                Versuche ein klareres Bild — gutes Licht und Abstand helfen.
              </Text>
              <Pressable onPress={retry} style={[styles.primaryBtn, { backgroundColor: c.ink, marginTop: 20 }]}>
                <Text style={styles.primaryBtnText}>Nochmal versuchen</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.hint, { color: c.tertiary }]}>
                KI-Schätzung für die sichtbare Portion — passe die Portion an und tippe auf „+" um es zu loggen.
              </Text>

              {foods.map((f, i) => {
                const mult = portionOf(i);
                const s = scaledFood(f, mult);
                const isLogged = logged.has(i);
                return (
                  <View
                    key={i}
                    style={[
                      styles.foodCard,
                      {
                        backgroundColor: isLogged ? c.surfaceSunken : c.surface,
                        borderColor: c.border,
                        opacity: isLogged ? 0.6 : 1,
                      },
                    ]}
                  >
                    <View style={styles.foodTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.foodName, { color: c.ink }]}>{f.name}</Text>
                        <Text style={[styles.foodPortion, { color: c.secondary }]}>{f.portion}</Text>
                        <Text style={[styles.foodMacros, { color: c.tertiary }]}>
                          {s.calories} kcal · {s.protein}g P · {s.carbs}g K · {s.fat}g F
                          {s.fiber > 0 ? ` · ${s.fiber}g Ballast.` : ""}
                        </Text>
                        {f.confidence ? (
                          <ConfidenceMeter level={f.confidence} style={styles.confidence} />
                        ) : null}
                      </View>
                      {isLogged ? (
                        <View style={[styles.loggedBadge, { backgroundColor: c.ink }]}>
                          <Feather name="check" size={14} color="#fff" />
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => logItem(i)}
                          hitSlop={8}
                          style={({ pressed }) => [
                            styles.addBtn,
                            { backgroundColor: c.ink, opacity: pressed ? 0.75 : 1 },
                          ]}
                        >
                          <Feather name="plus" size={16} color="#fff" />
                        </Pressable>
                      )}
                    </View>

                    {!isLogged && (
                      <View style={[styles.portionRow, { borderTopColor: c.border }]}>
                        <Text style={[styles.portionLabel, { color: c.tertiary }]}>Portion</Text>
                        <View style={[styles.stepper, { gap: 6 }]}>
                          <Pressable
                            onPress={() => adjustPortion(i, -0.25)}
                            disabled={mult <= 0.25}
                            hitSlop={8}
                            style={({ pressed }) => [
                              styles.stepBtn,
                              {
                                borderColor: c.border,
                                opacity: mult <= 0.25 ? 0.35 : pressed ? 0.6 : 1,
                              },
                            ]}
                          >
                            <Feather name="minus" size={16} color={c.ink} />
                          </Pressable>
                          <Text style={[styles.stepValue, { color: c.ink }]}>
                            {mult.toFixed(2).replace(/\.?0+$/, "")}×
                          </Text>
                          <Pressable
                            onPress={() => adjustPortion(i, 0.25)}
                            disabled={mult >= 10}
                            hitSlop={8}
                            style={({ pressed }) => [
                              styles.stepBtn,
                              {
                                borderColor: c.border,
                                opacity: mult >= 10 ? 0.35 : pressed ? 0.6 : 1,
                              },
                            ]}
                          >
                            <Feather name="plus" size={16} color={c.ink} />
                          </Pressable>
                          <View style={[styles.photoGramWrap, { borderColor: c.border, backgroundColor: c.surfaceSunken }]}>
                            <TextInput
                              value={gramInputs[i] ?? String(gramsOf(i))}
                              onChangeText={(t) => onItemGramChange(i, t)}
                              onBlur={() => onItemGramBlur(i)}
                              keyboardType="number-pad"
                              maxLength={4}
                              style={[styles.photoGramInput, { color: c.ink }]}
                              accessibilityLabel="Gramm eingeben"
                            />
                            <Text style={[styles.photoGramUnit, { color: c.tertiary }]}>g</Text>
                          </View>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}

              {foods.length > 1 && logged.size < foods.length && (
                <Pressable
                  onPress={logAll}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Feather name="plus-circle" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Alle loggen</Text>
                </Pressable>
              )}

              <Pressable
                onPress={retry}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name="camera" size={14} color={c.ink} />
                <Text style={[styles.secondaryBtnText, { color: c.ink }]}>Neues Foto</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  // ── Error / Unavailable ────────────────────────────────────────────────────

  if (phase === "error" || phase === "unavailable") {
    const isUnav = phase === "unavailable";
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Foto-Analyse" light={false} c={c} />
        <View style={styles.center}>
          {isUnav ? (
            <ErrorState
              title="Anmeldung erforderlich"
              message="Melde dich an, um die KI-Foto-Analyse zu nutzen."
            />
          ) : (
            <ErrorState
              title="Analyse nicht möglich"
              message="Die KI-Analyse ist derzeit nicht verfügbar. Bitte Verbindung prüfen oder Suche nutzen."
              retryLabel="Nochmal versuchen"
              onRetry={retry}
            />
          )}
        </View>
      </View>
    );
  }

  // ── Barcode review sheet ───────────────────────────────────────────────────

  if (mode === "barcode" && barcodeStatus === "review" && barcodeFood) {
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <CloseBar onClose={onClose} title="Gescanntes Produkt" light={false} c={c} />
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.hint, { color: c.tertiary }]}>
            Echte Nährwerte aus Open Food Facts — passe die Menge an und tippe auf „+" um es zu loggen.
          </Text>

          <BarcodeReviewCard
            c={c}
            food={barcodeFood}
            grams={barcodeGrams}
            mode={portionMode}
            logged={barcodeLogged}
            imageError={barcodeImageError}
            gramInput={gramInput}
            onLog={logBarcodeItem}
            onImageError={() => setBarcodeImageError(true)}
            onSetMode={switchPortionMode}
            onSelectUnit={selectServingUnit}
            onAdjustMultiplier={adjustBarcodeMultiplier}
            onAdjustGrams={adjustBarcodeGrams}
            onGramInputChange={onGramInputChange}
            onGramInputBlur={onGramInputBlur}
          />

          <Pressable
            onPress={rescanBarcode}
            style={({ pressed }) => [
              styles.secondaryBtn,
              { borderColor: c.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Feather name="maximize" size={14} color={c.ink} />
            <Text style={[styles.secondaryBtnText, { color: c.ink }]}>Nächsten Barcode scannen</Text>
          </Pressable>

          {barcodeLogged ? (
            <Pressable
              onPress={() => { tapFeedback(); onClose(); }}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Feather name="check" size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>Fertig</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // ── Camera viewfinder + analyzing ─────────────────────────────────────────

  const isBarcode = mode === "barcode";

  return (
    <View style={[styles.fill, { backgroundColor: "#000" }]}>
      <CameraView
        ref={camRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={isBarcode ? { barcodeTypes: [...BARCODE_TYPES] } : undefined}
        onBarcodeScanned={isBarcode ? onBarcode : undefined}
      />

      {/* Overlay grid / targeting frame */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {isBarcode ? (
          <View style={styles.reticleWrap}>
            <View style={styles.reticle} />
          </View>
        ) : (
          <View style={styles.frame}>
            {phase !== "analyzing" && (
              <View style={styles.scanHeadlineWrap}>
                <Text style={styles.scanHeadline}>Was isst du?</Text>
                <Text style={styles.scanSubline}>Fotografiere deine Mahlzeit — wir erkennen den Rest</Text>
              </View>
            )}
            <View style={[styles.corner, styles.cornerTL, { borderColor: "#fff" }]} />
            <View style={[styles.corner, styles.cornerTR, { borderColor: "#fff" }]} />
            <View style={[styles.corner, styles.cornerBL, { borderColor: "#fff" }]} />
            <View style={[styles.corner, styles.cornerBR, { borderColor: "#fff" }]} />
          </View>
        )}
      </View>

      <CloseBar
        onClose={onClose}
        title={isBarcode ? "Barcode scannen" : "Mahlzeit fotografieren"}
        light
        c={c}
        onInfo={isBarcode ? undefined : () => { tapFeedback(); setInfoOpen(true); }}
      />

      {/* Mode toggle (KI-Analyse ↔ Barcode) */}
      <View style={styles.modeToggleWrap} pointerEvents="box-none">
        <View style={styles.modeToggle}>
          {([
            { key: "photo", label: "KI-Analyse", icon: "zap" },
            { key: "barcode", label: "Barcode", icon: "maximize" },
          ] as const).map((m) => {
            const active = mode === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => switchMode(m.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.modeSeg,
                  active && styles.modeSegActive,
                ]}
              >
                <Feather name={m.icon} size={14} color={active ? "#000" : "#fff"} />
                <Text style={[styles.modeSegText, { color: active ? "#000" : "#fff" }]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Bottom controls */}
      {isBarcode ? (
        <View style={styles.bottomBar} pointerEvents="box-none">
          {barcodeStatus === "looking" ? (
            <>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.captureHint}>Produkt wird gesucht…</Text>
            </>
          ) : barcodeStatus === "notfound" || barcodeStatus === "error" ? (
            <>
              <Feather name="alert-circle" size={28} color="#fff" />
              <Text style={styles.captureHint}>
                {barcodeStatus === "notfound"
                  ? "Produkt nicht in der Datenbank gefunden. Versuche einen anderen Barcode oder die Textsuche."
                  : "Barcode-Suche fehlgeschlagen. Bitte Verbindung prüfen."}
              </Text>
              <Pressable
                onPress={rescanBarcode}
                style={({ pressed }) => [styles.reviewShotsBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Feather name="rotate-ccw" size={14} color="#fff" />
                <Text style={styles.reviewShotsText}>Erneut scannen</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.captureHint}>Barcode im Rahmen platzieren</Text>
              <Text style={styles.captureHint}>Open Food Facts · echte Makros</Text>
              <Pressable
                onPress={openManualBarcode}
                style={({ pressed }) => [styles.reviewShotsBtn, { opacity: pressed ? 0.7 : 1, marginTop: 6 }]}
              >
                <Feather name="hash" size={14} color="#fff" />
                <Text style={styles.reviewShotsText}>Barcode manuell eingeben</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <View style={styles.bottomBar} pointerEvents="box-none">
          <Text style={styles.captureHint}>
            {phase === "analyzing"
              ? "KI analysiert deine Mahlzeit…"
              : shots.length > 0
                ? `${shots.length}/${MAX_SHOTS} aufgenommen — weitere Perspektive macht es genauer`
                : "Halte die Kamera über dein Essen"}
          </Text>

          {phase === "analyzing" ? (
            <View style={styles.captureRing}>
              <ActivityIndicator size="large" color="#000" />
            </View>
          ) : (
            <Pressable
              onPress={() => void capture()}
              style={({ pressed }) => [
                styles.captureRing,
                !isBarcode && { borderColor: withAlpha(FUEL_ACCENT.orange, 0.55) },
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <View style={styles.captureInner} />
            </Pressable>
          )}

          {shots.length > 0 && phase !== "analyzing" ? (
            <Pressable
              onPress={() => { tapFeedback(); setPhase("multi"); }}
              style={({ pressed }) => [styles.reviewShotsBtn, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.reviewShotsText}>{shots.length} Fotos ansehen</Text>
              <Feather name="arrow-right" size={14} color="#fff" />
            </Pressable>
          ) : (
            <Text style={styles.captureHint}>
              {phase === "analyzing" ? "" : "GPT-4o Vision · geschätzte Makros"}
            </Text>
          )}
        </View>
      )}

      {/* Manual barcode entry overlay */}
      <Modal
        visible={manualBarcodeOpen}
        transparent
        animationType={reduce ? "none" : "slide"}
        onRequestClose={closeManualBarcode}
      >
        <Pressable style={styles.sheetBackdrop} onPress={closeManualBarcode}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ width: "100%" }}>
            <Pressable style={[styles.manualSheet, { backgroundColor: withAlpha("#fff", 0.97) }]} onPress={(e) => e.stopPropagation()}>
              <View style={styles.sheetHandle} />
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <Text style={[styles.sheetTitle, { color: "#000" }]}>Barcode manuell eingeben</Text>
                <Pressable onPress={closeManualBarcode} hitSlop={10} accessibilityRole="button" accessibilityLabel="Schließen">
                  <Feather name="x" size={22} color="#555" />
                </Pressable>
              </View>
              <Text style={[styles.manualEntryHint, { color: "#555" }]}>
                Gib die Ziffern unter dem Barcode ein (6–14 Stellen).
              </Text>
              <View style={[styles.manualEntryBox, { backgroundColor: "#f5f5f5", borderColor: "#ccc" }]}>
                <Feather name="hash" size={16} color="#888" />
                <TextInput
                  value={manualBarcodeInput}
                  onChangeText={(t) => setManualBarcodeInput(sanitizeBarcodeInput(t))}
                  placeholder="z. B. 4008400404127"
                  placeholderTextColor="#aaa"
                  keyboardType="number-pad"
                  style={[styles.manualEntryInput, { color: "#000" }]}
                  autoFocus
                  onSubmitEditing={submitManualBarcode}
                  returnKeyType="search"
                  maxLength={14}
                />
              </View>
              <Pressable
                onPress={submitManualBarcode}
                disabled={!/^\d{6,14}$/.test(manualBarcodeInput)}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: "#000",
                    opacity: !/^\d{6,14}$/.test(manualBarcodeInput) ? 0.35 : pressed ? 0.8 : 1,
                    marginTop: 4,
                  },
                ]}
              >
                <Feather name="search" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Produkt suchen</Text>
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* How-to explanation sheet */}
      <Modal
        visible={infoOpen}
        transparent
        animationType={reduce ? "none" : "fade"}
        onRequestClose={() => setInfoOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setInfoOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>So fotografierst du richtig</Text>
            {HOW_TO_STEPS.map((s, i) => (
              <View key={i} style={styles.stepRow}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{s.title}</Text>
                  <Text style={styles.stepBody}>{s.body}</Text>
                </View>
              </View>
            ))}
            <Text style={styles.sheetNote}>
              Mehr Fotos = genauere Schätzung = bessere Score-Daten.
            </Text>
            <Pressable
              onPress={() => { tapFeedback(); setInfoOpen(false); }}
              style={({ pressed }) => [styles.sheetBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={styles.sheetBtnText}>Verstanden</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ─── Barcode review card ──────────────────────────────────────────────────────

/**
 * Shared "Gescanntes Produkt" card (web + native). Renders the product photo,
 * the permanent "Werte pro 100 g" badge, the scaled macros for the chosen gram
 * amount, and a three-way portion control (Portion / Gramm / Stück). The card
 * only *displays* — all state lives in the parent so both platforms stay in sync.
 */
function BarcodeReviewCard({
  c,
  food,
  grams,
  mode,
  logged,
  imageError,
  gramInput,
  onLog,
  onImageError,
  onSetMode,
  onSelectUnit,
  onAdjustMultiplier,
  onAdjustGrams,
  onGramInputChange,
  onGramInputBlur,
}: {
  c: ReturnType<typeof useColors>;
  food: ExternalFood;
  grams: number;
  mode: PortionMode;
  logged: boolean;
  imageError: boolean;
  gramInput: string;
  onLog: () => void;
  onImageError: () => void;
  onSetMode: (m: PortionMode) => void;
  onSelectUnit: (grams: number) => void;
  onAdjustMultiplier: (delta: number) => void;
  onAdjustGrams: (delta: number) => void;
  onGramInputChange: (t: string) => void;
  onGramInputBlur: () => void;
}) {
  const s = scaleExternalFood(food, grams / 100);
  const units = food.servingUnits ?? [];
  const hasUnits = units.length > 0;
  const showImage = !!food.imageUrl && !imageError;

  const tabs: { key: PortionMode; label: string }[] = [
    { key: "multiplier", label: "Portion" },
    { key: "gram", label: "Gramm" },
    ...(hasUnits ? [{ key: "quickselect" as const, label: "Stück" }] : []),
  ];

  return (
    <View
      style={[
        styles.foodCard,
        {
          backgroundColor: logged ? c.surfaceSunken : c.surface,
          borderColor: c.border,
          opacity: logged ? 0.6 : 1,
        },
      ]}
    >
      <View style={[styles.foodTopRow, { alignItems: "flex-start" }]}>
        {showImage ? (
          <Image
            source={{ uri: food.imageUrl }}
            onError={onImageError}
            style={[styles.barcodeThumb, { borderColor: c.border, backgroundColor: c.surfaceSunken }]}
            resizeMode="cover"
          />
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.foodName, { color: c.ink }]}>
            {food.name}{food.brand ? ` · ${food.brand}` : ""}
          </Text>
          <View style={styles.badgeRow}>
            <View style={[styles.per100Badge, { borderColor: c.border }]}>
              <Text style={[styles.per100BadgeText, { color: c.tertiary }]}>Werte pro 100 g</Text>
            </View>
            {food.nutriScore ? (
              <View style={[styles.per100Badge, { borderColor: c.border }]}>
                <Text style={[styles.per100BadgeText, { color: c.tertiary }]}>
                  Nutri-Score {food.nutriScore.toUpperCase()}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.foodMacros, { color: c.tertiary }]}>
            {s.calories} kcal · {s.protein}g P · {s.carbs}g K · {s.fat}g F
            {s.fiber > 0 ? ` · ${s.fiber}g Ballast.` : ""}
          </Text>
          <Text style={[styles.foodPortion, { color: c.secondary, marginTop: 3 }]}>
            für {grams} g
          </Text>
        </View>
        {logged ? (
          <View style={[styles.loggedBadge, { backgroundColor: c.ink }]}>
            <Feather name="check" size={14} color="#fff" />
          </View>
        ) : (
          <Pressable
            onPress={onLog}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Produkt loggen"
            style={({ pressed }) => [styles.addBtn, { backgroundColor: c.ink, opacity: pressed ? 0.75 : 1 }]}
          >
            <Feather name="plus" size={16} color="#fff" />
          </Pressable>
        )}
      </View>

      {!logged && (
        <View style={[styles.portionCol, { borderTopColor: c.border }]}>
          <View style={[styles.segRow, { borderColor: c.border }]}>
            {tabs.map((t) => {
              const active = mode === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => onSetMode(t.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.seg, active && { backgroundColor: c.ink }]}
                >
                  <Text style={[styles.segText, { color: active ? "#fff" : c.secondary }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {mode === "quickselect" && hasUnits ? (
            <View style={styles.chipRow}>
              {units.map((u) => {
                const active = grams === u.grams;
                return (
                  <Pressable
                    key={u.label}
                    onPress={() => onSelectUnit(u.grams)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.chip, { borderColor: active ? c.ink : c.border, backgroundColor: active ? c.ink : "transparent" }]}
                  >
                    <Text style={[styles.chipText, { color: active ? "#fff" : c.ink }]}>{u.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : mode === "gram" ? (
            <View style={styles.stepper}>
              <Pressable
                onPress={() => onAdjustGrams(-10)}
                disabled={grams <= BARCODE_MIN_G}
                hitSlop={8}
                style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, opacity: grams <= BARCODE_MIN_G ? 0.35 : pressed ? 0.6 : 1 }]}
              >
                <Feather name="minus" size={16} color={c.ink} />
              </Pressable>
              <View style={[styles.gramInputBox, { borderColor: c.border }]}>
                <TextInput
                  value={gramInput}
                  onChangeText={onGramInputChange}
                  onBlur={onGramInputBlur}
                  keyboardType="number-pad"
                  style={[styles.gramInput, { color: c.ink }]}
                  returnKeyType="done"
                  maxLength={4}
                  accessibilityLabel="Gramm eingeben"
                />
                <Text style={[styles.gramUnit, { color: c.tertiary }]}>g</Text>
              </View>
              <Pressable
                onPress={() => onAdjustGrams(10)}
                disabled={grams >= BARCODE_MAX_G}
                hitSlop={8}
                style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, opacity: grams >= BARCODE_MAX_G ? 0.35 : pressed ? 0.6 : 1 }]}
              >
                <Feather name="plus" size={16} color={c.ink} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.stepper}>
              <Pressable
                onPress={() => onAdjustMultiplier(-0.25)}
                disabled={grams <= 25}
                hitSlop={8}
                style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, opacity: grams <= 25 ? 0.35 : pressed ? 0.6 : 1 }]}
              >
                <Feather name="minus" size={16} color={c.ink} />
              </Pressable>
              <Text style={[styles.stepValue, { color: c.ink }]}>{multiplierLabel(grams)}</Text>
              <Pressable
                onPress={() => onAdjustMultiplier(0.25)}
                disabled={grams >= 1000}
                hitSlop={8}
                style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, opacity: grams >= 1000 ? 0.35 : pressed ? 0.6 : 1 }]}
              >
                <Feather name="plus" size={16} color={c.ink} />
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ─── Thumbnail strip ──────────────────────────────────────────────────────────

function ThumbStrip({
  shots,
  c,
  size,
  onRemove,
}: {
  shots: string[];
  c: ReturnType<typeof useColors>;
  size: number;
  onRemove?: (i: number) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, paddingVertical: 2 }}
    >
      {shots.map((b64, i) => (
        <View key={i} style={{ width: size, height: size }}>
          <Image
            source={{ uri: dataUri(b64) }}
            style={[styles.thumb, { width: size, height: size, borderColor: c.border }]}
          />
          {onRemove ? (
            <Pressable
              onPress={() => onRemove(i)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Foto ${i + 1} entfernen`}
              style={styles.thumbRemove}
            >
              <Feather name="x" size={13} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

// ─── Local callout (monochrome, matches the shared Callout look) ───────────────

function LocalCallout({
  c,
  icon,
  text,
}: {
  c: ReturnType<typeof useColors>;
  icon: React.ComponentProps<typeof Feather>["name"];
  text: string;
}) {
  return (
    <View style={[styles.callout, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
      <Feather name={icon} size={15} color={c.ink} />
      <Text style={[styles.calloutText, { color: c.ink }]}>{text}</Text>
    </View>
  );
}

// ─── Shared header bar ────────────────────────────────────────────────────────

function CloseBar({
  onClose,
  title,
  light,
  c,
  onInfo,
}: {
  onClose: () => void;
  title: string;
  light: boolean;
  c: ReturnType<typeof useColors>;
  onInfo?: () => void;
}) {
  const fg = light ? "#fff" : c.ink;
  const bg = light ? withAlpha("#000", 0.35) : "transparent";
  return (
    <View style={[styles.header, { backgroundColor: bg }]}>
      <Text style={[styles.headerTitle, { color: fg }]}>{title}</Text>
      <View style={styles.headerActions}>
        {onInfo ? (
          <Pressable onPress={onInfo} hitSlop={12} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="So fotografierst du richtig">
            <Feather name="help-circle" size={22} color={fg} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => { tapFeedback(); onClose(); }} hitSlop={12} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Schließen">
          <Feather name="x" size={22} color={fg} />
        </Pressable>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 16,
  },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 17, flex: 1 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  closeBtn: { padding: 4 },

  msg: { fontFamily: "Inter_600SemiBold", fontSize: 17, textAlign: "center", marginBottom: 8 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center", lineHeight: 20 },
  hint: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18, marginBottom: 4 },
  counter: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.4 },

  permTitle: { fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff", textAlign: "center", marginBottom: 10 },
  permSub: { fontFamily: "Inter_400Regular", fontSize: 15, color: "rgba(255,255,255,0.7)", textAlign: "center", lineHeight: 22, marginBottom: 24 },

  // Thumbnails
  thumb: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: "#0000000d",
  },
  thumbRemove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#1D1D1F",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },

  // Context / description
  fieldLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  descBox: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  descInput: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 21,
    minHeight: 64,
    maxHeight: 140,
    padding: 0,
    textAlignVertical: "top",
  },
  voiceBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  voiceHint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },

  callout: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  calloutText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },

  linkBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10 },
  linkBtnText: { fontFamily: "Inter_500Medium", fontSize: 14 },

  foodCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  detectedHeroWrap: {
    width: "100%",
    height: 260,
    position: "relative",
  },
  detectedHeroImg: {
    width: "100%",
    height: "100%",
  },
  detectedHeroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.15)",
  },
  detectedCard: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 6,
  },
  detectedLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.2,
    color: "#8A8A8A",
    marginBottom: 4,
  },
  detectedName: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#111111",
  },
  detectedKcal: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: "#8A8A8A",
    marginTop: 2,
    marginBottom: 10,
  },
  detectedMacroRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  detectedMacroChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  detectedMacroDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  detectedMacroTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#3A3A3A",
  },
  foodTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  portionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  portionLabel: { fontFamily: "Inter_500Medium", fontSize: 13 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    minWidth: 44,
    textAlign: "center",
  },
  photoGramWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 2,
  },
  photoGramInput: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    minWidth: 36,
    textAlign: "right",
    padding: 0,
  },
  photoGramUnit: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
  },
  barcodeThumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  per100Badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  per100BadgeText: { fontFamily: "Inter_500Medium", fontSize: 11 },
  portionCol: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  segRow: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  seg: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  gramInputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    height: 40,
    minWidth: 96,
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  gramInput: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    minWidth: 44,
    textAlign: "center",
    padding: 0,
  },
  gramUnit: { fontFamily: "Inter_500Medium", fontSize: 13 },
  foodName: { fontFamily: "Inter_600SemiBold", fontSize: 15, marginBottom: 2 },
  foodPortion: { fontFamily: "Inter_400Regular", fontSize: 12, marginBottom: 3 },
  foodMacros: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  confidence: { marginTop: 8 },

  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  loggedBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 99,
  },
  primaryBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },

  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 99,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  secondaryBtnText: { fontFamily: "Inter_500Medium", fontSize: 14 },

  // Viewfinder
  frame: {
    flex: 1,
    margin: 48,
    position: "relative",
  },
  scanHeadlineWrap: {
    position: "absolute",
    top: -32,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  scanHeadline: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: "#fff",
    textAlign: "center",
  },
  scanSubline: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.75)",
    textAlign: "center",
    marginTop: 6,
    paddingHorizontal: 24,
  },
  corner: {
    position: "absolute",
    width: 28,
    height: 28,
    borderWidth: 3,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 4 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 4 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 4 },

  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 56,
    paddingTop: 20,
    alignItems: "center",
    gap: 16,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  captureHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    paddingHorizontal: 20,
  },
  captureRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.5)",
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "#000",
  },
  reviewShotsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  reviewShotsText: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" },

  // Mode toggle (KI-Analyse ↔ Barcode)
  modeToggleWrap: { alignItems: "center", marginTop: 4 },
  modeToggle: {
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 99,
    padding: 4,
    gap: 4,
  },
  modeSeg: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 99,
  },
  modeSegActive: { backgroundColor: "#fff" },
  modeSegText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  // Barcode scanning reticle
  reticleWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  reticle: {
    width: 260,
    height: 150,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
  },

  // Barcode review badge
  scanBadge: {
    alignSelf: "flex-start",
    marginTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  scanBadgeText: { fontFamily: "Inter_500Medium", fontSize: 11 },

  // How-to sheet
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#1D1D1F",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 44,
    gap: 14,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
    alignSelf: "center",
    marginBottom: 4,
  },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 19, color: "#fff", letterSpacing: -0.3 },
  stepRow: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  stepNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { fontFamily: "Inter_700Bold", fontSize: 13, color: "#fff" },
  stepTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff", marginBottom: 2 },
  stepBody: { fontFamily: "Inter_400Regular", fontSize: 13.5, color: "rgba(255,255,255,0.7)", lineHeight: 19 },
  sheetNote: { fontFamily: "Inter_500Medium", fontSize: 13, color: "rgba(255,255,255,0.55)", marginTop: 2 },
  sheetBtn: {
    marginTop: 6,
    backgroundColor: "#fff",
    borderRadius: 99,
    paddingVertical: 14,
    alignItems: "center",
  },
  sheetBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#1D1D1F" },

  // Manual barcode entry
  manualEntryBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  manualEntryInput: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 16,
    padding: 0,
  },
  manualEntryHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  manualSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 44,
    gap: 0,
  },
});
