import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { PostPrivacyLevel } from "@/lib/types";

interface PrivacyOption {
  id: PostPrivacyLevel;
  label: string;
  description: string;
  icon: string;
}

const PRIVACY_OPTIONS: PrivacyOption[] = [
  { id: "achievement_only", label: "Nur Leistung", description: "Zeigt nur Meilensteine & Achievements — keine Metriken.", icon: "award" },
  { id: "selected_stats", label: "Ausgewählte Daten", description: "Du wählst, welche Metriken sichtbar sind.", icon: "sliders" },
  { id: "full_stats", label: "Alle Daten", description: "Alle relevanten Gesundheitsdaten dieses Posts.", icon: "bar-chart-2" },
  { id: "anonymous", label: "Anonym", description: "Post ohne Namen oder Profil — nur der Inhalt.", icon: "eye-off" },
];

interface SharePrivacySheetProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (level: PostPrivacyLevel, opts: PrivacyOptions) => void;
  showLocationToggles?: boolean;
}

export interface PrivacyOptions {
  level: PostPrivacyLevel;
  shareDistance: boolean;
  shareRoute: boolean;
  shareHR: boolean;
  shareScoreImpact: boolean;
}

export function SharePrivacySheet({ visible, onClose, onConfirm, showLocationToggles }: SharePrivacySheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [level, setLevel] = useState<PostPrivacyLevel>("selected_stats");
  const [shareDistance, setShareDistance] = useState(true);
  const [shareRoute, setShareRoute] = useState(false);
  const [shareHR, setShareHR] = useState(true);
  const [shareScoreImpact, setShareScoreImpact] = useState(true);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.handle, { backgroundColor: c.border }]} />
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <Text style={[styles.headerTitle, { color: c.ink }]}>Privatsphäre-Einstellungen</Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Feather name="x" size={20} color={c.secondary} />
          </Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, gap: 12 }}>
          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>WAS TEILST DU?</Text>
          {PRIVACY_OPTIONS.map((opt) => {
            const on = level === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => { tapFeedback(); setLevel(opt.id); }}
                style={[
                  styles.optionCard,
                  {
                    backgroundColor: on ? c.ink : c.surface,
                    borderColor: on ? c.ink : c.border,
                    borderRadius: c.radiusSm,
                  },
                ]}
              >
                <View style={styles.optionHead}>
                  <Feather name={opt.icon as never} size={16} color={on ? "#fff" : c.ink} />
                  <Text style={[styles.optionLabel, { color: on ? "#fff" : c.ink }]}>{opt.label}</Text>
                  {on && <Feather name="check" size={16} color="#fff" style={{ marginLeft: "auto" }} />}
                </View>
                <Text style={[styles.optionDesc, { color: on ? "rgba(255,255,255,0.75)" : c.secondary }]}>
                  {opt.description}
                </Text>
              </Pressable>
            );
          })}

          {showLocationToggles && (
            <>
              <View style={{ height: 8 }} />
              <Text style={[styles.sectionLabel, { color: c.tertiary }]}>STANDORT & ROUTE</Text>
              <View style={[styles.togglesCard, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
                <ToggleRow label="Distanz teilen" value={shareDistance} onChange={setShareDistance} c={c} />
                <ToggleRow label="Route teilen" value={shareRoute} onChange={setShareRoute} c={c} note="Standardmäßig aus" />
                <ToggleRow label="Herzfrequenz teilen" value={shareHR} onChange={setShareHR} c={c} />
                <ToggleRow label="Score-Auswirkung teilen" value={shareScoreImpact} onChange={setShareScoreImpact} c={c} last />
              </View>
              <Text style={[styles.privacyNote, { color: c.tertiary }]}>
                Route und Standort sind standardmäßig deaktiviert. Dein genauer Ort wird nie geteilt.
              </Text>
            </>
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: 20, gap: 10 }}>
          <Pressable
            onPress={() => {
              tapFeedback();
              onConfirm(level, { level, shareDistance, shareRoute, shareHR, shareScoreImpact });
              onClose();
            }}
            style={[styles.confirmBtn, { backgroundColor: c.ink, borderRadius: c.radiusSm }]}
          >
            <Text style={styles.confirmTxt}>Veröffentlichen</Text>
          </Pressable>
          <Pressable onPress={onClose} style={{ alignItems: "center", paddingVertical: 8 }}>
            <Text style={[styles.cancelTxt, { color: c.secondary }]}>Abbrechen</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
  c,
  note,
  last,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  c: ReturnType<typeof useColors>;
  note?: string;
  last?: boolean;
}) {
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14 },
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink }}>{label}</Text>
        {note && <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 1 }}>{note}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: c.surfaceSunken, true: c.ink }}
        thumbColor="#fff"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 10 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  optionCard: { padding: 14, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  optionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  optionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  optionDesc: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 18, marginLeft: 26 },
  togglesCard: { overflow: "hidden" },
  privacyNote: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  confirmBtn: { paddingVertical: 15, alignItems: "center" },
  confirmTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },
  cancelTxt: { fontFamily: "Inter_500Medium", fontSize: 14 },
});
