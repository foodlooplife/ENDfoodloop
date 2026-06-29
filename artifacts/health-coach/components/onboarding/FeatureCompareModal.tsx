import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

interface FeatureRow {
  label: string;
  free: boolean | "addon";
  athlete: boolean | "addon";
  longevity: boolean | "addon";
  soon?: boolean;
}

interface FeatureCategory {
  title: string;
  rows: FeatureRow[];
}

const FEATURE_CATEGORIES: FeatureCategory[] = [
  {
    title: "Biological Score & Verlauf",
    rows: [
      { label: "Täglicher Biological Score", free: true, athlete: true, longevity: true },
      { label: "4-Säulen-Übersicht", free: true, athlete: true, longevity: true },
      { label: "Score-Details & Treiber", free: true, athlete: true, longevity: true },
      { label: "7-Tage Score-Verlauf", free: true, athlete: true, longevity: true },
      { label: "30- & 90-Tage Score-Verlauf", free: false, athlete: true, longevity: true },
    ],
  },
  {
    title: "AI Coach",
    rows: [
      { label: "AI-Coach Chat", free: false, athlete: true, longevity: true },
      { label: "AI Tagesplan & Check-in", free: false, athlete: true, longevity: true },
      { label: "AI Wochenreview", free: false, athlete: true, longevity: true },
      { label: "Coach-Rollen (Performance / Longevity / Rehab)", free: false, athlete: false, longevity: true },
    ],
  },
  {
    title: "Recover",
    rows: [
      { label: "HRV-Fingerabdruck", free: false, athlete: true, longevity: true },
      { label: "Schlaf-Ursachenanalyse", free: false, athlete: true, longevity: true },
      { label: "Wind-Down & Abendroutine", free: false, athlete: true, longevity: true },
      { label: "Smart-Alarm (Leichtschlaf-Fenster)", free: false, athlete: false, longevity: true, soon: true },
      { label: "Biohacking-Protokolle", free: false, athlete: false, longevity: true },
    ],
  },
  {
    title: "Move",
    rows: [
      { label: "Trainings-Kalibrierung & ACWR", free: false, athlete: true, longevity: true },
      { label: "Verletzungsrisiko", free: false, athlete: true, longevity: true },
      { label: "VO₂max-Schätzung", free: false, athlete: true, longevity: true },
      { label: "Strukturierte Laufpläne", free: false, athlete: false, longevity: true },
    ],
  },
  {
    title: "Fuel",
    rows: [
      { label: "Makro-Tracker", free: true, athlete: true, longevity: true },
      { label: "Mahlzeiten-Planer (Tag / Woche / Einkauf)", free: false, athlete: true, longevity: true },
      { label: "Barcode-Scanner", free: false, athlete: true, longevity: true },
      { label: "Chrono-Ernährung", free: false, athlete: true, longevity: true },
      { label: "Foto-Ernährungsanalyse (GPT-4o Vision)", free: false, athlete: false, longevity: true },
      { label: "Stoffwechsel-Fingerprint (gemessener TDEE)", free: false, athlete: false, longevity: true },
    ],
  },
  {
    title: "Mind",
    rows: [
      { label: "Kognitive Tagesprognose", free: false, athlete: true, longevity: true },
      { label: "Burnout-Risiko", free: false, athlete: true, longevity: true },
      { label: "Dopamin-Status", free: false, athlete: false, longevity: true },
    ],
  },
  {
    title: "Connect & Reports",
    rows: [
      { label: "Loop-Match (Partner-Matching)", free: true, athlete: true, longevity: true },
      { label: "Rewards-Programm", free: true, athlete: true, longevity: true },
      { label: "Shop & Supplement-Empfehlungen", free: true, athlete: true, longevity: true },
    ],
  },
  {
    title: "Hardware & Diagnostics",
    rows: [
      { label: "Corporate-Dashboard (n≥10)", free: false, athlete: false, longevity: "addon" },
    ],
  },
];

function CellIcon({
  value,
  color,
  dimColor,
}: {
  value: boolean | "addon";
  color: string;
  dimColor: string;
}) {
  if (value === "addon") {
    return (
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 9, color: dimColor, letterSpacing: 0.3 }}>
        Add-on
      </Text>
    );
  }
  if (value) {
    return <Feather name="check" size={15} color={color} />;
  }
  return <Feather name="minus" size={14} color={dimColor} />;
}

export function FeatureCompareModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();

  const colW = 44;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: c.background, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: c.g5 }]} />

          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: c.ink }]}>
              Features vergleichen
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          <View style={[styles.colHeader, { borderBottomColor: c.border }]}>
            <View style={{ flex: 1 }} />
            {(["Free", "Athlete", "Longevity"] as const).map((name) => (
              <View key={name} style={[styles.colLabel, { width: colW }]}>
                <Text style={[styles.colLabelText, { color: c.ink }]}>{name}</Text>
              </View>
            ))}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 16 }}
          >
            {FEATURE_CATEGORIES.map((cat) => (
              <View key={cat.title}>
                <View
                  style={[
                    styles.catHeader,
                    { backgroundColor: c.surfaceSunken },
                  ]}
                >
                  <Text style={[styles.catTitle, { color: c.tertiary }]}>
                    {cat.title.toUpperCase()}
                  </Text>
                </View>
                {cat.rows.map((row, i) => (
                  <View
                    key={row.label}
                    style={[
                      styles.row,
                      {
                        borderBottomColor: c.border,
                        borderBottomWidth:
                          i < cat.rows.length - 1
                            ? StyleSheet.hairlineWidth
                            : 0,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.rowLabel, { color: c.secondary }]}>
                        {row.label}
                        {row.soon ? (
                          <Text style={{ color: c.tertiary, fontSize: 10 }}>
                            {" "}Bald
                          </Text>
                        ) : null}
                      </Text>
                    </View>
                    {(["free", "athlete", "longevity"] as const).map((t) => (
                      <View
                        key={t}
                        style={[styles.cell, { width: colW }]}
                      >
                        <CellIcon
                          value={row[t]}
                          color={c.ink}
                          dimColor={c.g5}
                        />
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>

          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}
          >
            <Text style={styles.closeBtnText}>Schließen</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "90%",
    paddingTop: 12,
    paddingHorizontal: 0,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  title: {
    flex: 1,
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    letterSpacing: -0.4,
  },
  colHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  colLabel: {
    alignItems: "center",
  },
  colLabelText: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    letterSpacing: -0.1,
  },
  catHeader: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    marginTop: 4,
  },
  catTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 0.8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  rowLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    lineHeight: 18,
  },
  cell: {
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    marginHorizontal: 20,
    marginTop: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  closeBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: "#fff",
  },
});
