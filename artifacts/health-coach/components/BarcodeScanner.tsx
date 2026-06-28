// FoodLoop barcode scanner.
//
// A full-screen overlay that resolves a real product barcode via expo-camera
// and hands the code back to the caller. Degrades cleanly:
//   - web (no camera scanning): a manual barcode entry field
//   - permission denied: a request / "open settings" path
// The caller does the actual product lookup (lib/nutrition.lookupBarcode).

import { Feather } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import React, { useRef, useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e"] as const;

export function BarcodeScanner({
  onClose,
  onScanned,
}: {
  onClose: () => void;
  onScanned: (code: string) => void;
}) {
  const c = useColors();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState("");
  const handled = useRef(false);

  const finish = (code: string) => {
    if (handled.current) return;
    handled.current = true;
    tapFeedback();
    onScanned(code.trim());
  };

  const onBarcode = (r: BarcodeScanningResult) => {
    if (r.data && /^\d{6,14}$/.test(r.data.trim())) finish(r.data);
  };

  const Header = (
    <View style={styles.header}>
      <Text style={[styles.title, { color: "#fff" }]}>Barcode scannen</Text>
      <Pressable onPress={() => { tapFeedback(); onClose(); }} hitSlop={10} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Scanner schließen">
        <Feather name="x" size={22} color="#fff" />
      </Pressable>
    </View>
  );

  // ---- Web / manual entry path --------------------------------------------
  const ManualEntry = (
    <View style={[styles.manualWrap, { backgroundColor: c.background }]}>
      <View style={styles.manualHeader}>
        <Text style={[styles.manualTitle, { color: c.ink }]}>Barcode eingeben</Text>
        <Pressable onPress={() => { tapFeedback(); onClose(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Scanner schließen">
          <Feather name="x" size={22} color={c.tertiary} />
        </Pressable>
      </View>
      <Text style={[styles.manualHint, { color: c.secondary }]}>
        {Platform.OS === "web"
          ? "Kamera-Scan ist nur in der App verfügbar. Gib die Ziffern unter dem Barcode ein, um das Produkt zu finden."
          : "Gib die Ziffern unter dem Barcode ein."}
      </Text>
      <View style={[styles.manualBox, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Feather name="hash" size={16} color={c.tertiary} />
        <TextInput
          value={manual}
          onChangeText={(t) => setManual(t.replace(/[^\d]/g, ""))}
          placeholder="z. B. 4008400404127"
          placeholderTextColor={c.tertiary}
          keyboardType="number-pad"
          style={[styles.manualInput, { color: c.ink }]}
          autoFocus
        />
      </View>
      <Pressable
        disabled={!/^\d{6,14}$/.test(manual)}
        onPress={() => finish(manual)}
        style={({ pressed }) => [
          styles.manualBtn,
          { backgroundColor: c.ink, opacity: !/^\d{6,14}$/.test(manual) ? 0.4 : pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={styles.manualBtnText}>Produkt suchen</Text>
      </Pressable>
    </View>
  );

  if (Platform.OS === "web") return ManualEntry;

  // ---- Permission states ---------------------------------------------------
  if (!permission) {
    return (
      <View style={[styles.fill, { backgroundColor: "#000", justifyContent: "center" }]}>
        {Header}
      </View>
    );
  }

  if (!permission.granted) {
    const blocked = permission.status === "denied" && !permission.canAskAgain;
    return (
      <View style={[styles.permWrap, { backgroundColor: c.background }]}>
        <View style={styles.manualHeader}>
          <Text style={[styles.manualTitle, { color: c.ink }]}>Kamera benötigt</Text>
          <Pressable onPress={() => { tapFeedback(); onClose(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Scanner schließen">
            <Feather name="x" size={22} color={c.tertiary} />
          </Pressable>
        </View>
        <Text style={[styles.manualHint, { color: c.secondary }]}>
          FoodLoop braucht Kamerazugriff, um Lebensmittel-Barcodes zu scannen.
        </Text>
        <Pressable
          onPress={async () => {
            tapFeedback();
            if (blocked) {
              if (Platform.OS !== "web") {
                try { await Linking.openSettings(); } catch {}
              }
            } else {
              await requestPermission();
            }
          }}
          style={({ pressed }) => [styles.manualBtn, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.manualBtnText}>
            {blocked ? "Einstellungen öffnen" : "Kamera erlauben"}
          </Text>
        </Pressable>
        <View style={{ marginTop: 16 }}>{ManualEntry}</View>
      </View>
    );
  }

  // ---- Live scanner --------------------------------------------------------
  return (
    <View style={[styles.fill, { backgroundColor: "#000" }]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={onBarcode}
      />
      <View style={styles.scanOverlay} pointerEvents="box-none">
        {Header}
        <View style={styles.reticleWrap} pointerEvents="none">
          <View style={styles.reticle} />
          <Text style={styles.reticleHint}>Barcode im Rahmen platzieren</Text>
        </View>
        <View style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "web" ? 80 : 56,
    paddingBottom: 16,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 18 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  scanOverlay: { ...StyleSheet.absoluteFillObject },
  reticleWrap: { alignItems: "center", marginTop: 40 },
  reticle: {
    width: 260,
    height: 150,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
  },
  reticleHint: {
    marginTop: 16,
    color: "rgba(255,255,255,0.85)",
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  manualWrap: { flex: 1, paddingHorizontal: 20, paddingTop: Platform.OS === "web" ? 80 : 56 },
  permWrap: { flex: 1, paddingHorizontal: 20, paddingTop: Platform.OS === "web" ? 80 : 56 },
  manualHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  manualTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  manualHint: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, marginBottom: 16 },
  manualBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  manualInput: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 16, padding: 0 },
  manualBtn: { borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  manualBtnText: { color: "#fff", fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
