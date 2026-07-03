import { Feather } from "@expo/vector-icons";
import React, { useCallback, useMemo, useState } from "react";
import { useStableGetToken } from "@/hooks/useStableGetToken";
import {
  Alert,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LabMetricCard } from "@/components/LabMetricCard";
import { withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { attributeLabTrend, buildLabSections, buildLabSummary, buildLabTimeline } from "@/lib/labTimeline";
import { clinicalDataConsentGranted } from "@/lib/consentGates";
import { LabEntry, LabMetricCategory } from "@/lib/types";

const SECTION_META: Record<LabMetricCategory, { title: string; subtitle: string }> = {
  vitals: { title: "Vitalwerte", subtitle: "Direkt aus deinem Health Graph" },
  body: { title: "Körper", subtitle: "Gewicht & Körperzusammensetzung" },
  lab: { title: "Laborwerte (Demo)", subtitle: "Deterministisch abgeleitet · nicht klinisch validiert" },
};
const SECTION_ORDER: LabMetricCategory[] = ["vitals", "body", "lab"];

const LAB_PRESETS = [
  { key: "vitaminD",    label: "Vitamin D",          unit: "ng/ml",   metricKey: "lab_vitamin_d",   hint: "Normalwert 30–100" },
  { key: "cholesterol", label: "LDL-Cholesterin",    unit: "mg/dl",   metricKey: "lab_ldl",         hint: "Ziel < 100" },
  { key: "glucose",     label: "Nüchternglukose",    unit: "mg/dl",   metricKey: "blood_glucose",   hint: "Normalwert 70–99" },
  { key: "inflammation",label: "hs-CRP",             unit: "mg/l",    metricKey: "lab_crp",         hint: "Ziel < 1,0" },
  { key: "ferritin",    label: "Ferritin",           unit: "μg/l",    metricKey: "lab_ferritin",    hint: "Ziel 20–300" },
  { key: "vitaminB12",  label: "Vitamin B12",        unit: "pmol/l",  metricKey: "lab_vitamin_b12", hint: "Normalwert > 148" },
  { key: "tsh",         label: "TSH",                unit: "mU/l",    metricKey: "lab_tsh",         hint: "Normalwert 0,4–4,0" },
  { key: "hba1c",       label: "HbA1c",              unit: "mmol/mol",metricKey: "lab_hba1c",       hint: "Ziel < 39" },
  { key: "ekg_hr",      label: "EKG Ruhe-HF",        unit: "bpm",     metricKey: "ekg_resting_hr",  hint: "Ziel 50–80" },
] as const;

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatEntryDate(d: string) {
  const parts = d.split("-");
  if (parts.length !== 3) return d;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export default function LabTimelineScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    history,
    labEntries,
    addLabEntry,
    removeLabEntry,
    consents,
    loggedMeals,
    foodLogs,
    fuelIntakes,
    workoutSessions,
    runSessions,
    protocolCompletions,
    recoveryLogs,
  } = useFoodLoop();

  const todayActions = useMemo(() => ({
    loggedMeals,
    foodLogs,
    fuelIntakes,
    workoutSessions,
    runSessions,
    protocolCompletions,
    recoveryLogs,
  }), [loggedMeals, foodLogs, fuelIntakes, workoutSessions, runSessions, protocolCompletions, recoveryLogs]);
  const getToken = useStableGetToken();

  const clinicalConsent = clinicalDataConsentGranted(consents);

  const metrics = useMemo(() => buildLabTimeline(history, labEntries), [history, labEntries]);
  const summary = useMemo(() => buildLabSummary(metrics), [metrics]);
  const sections = useMemo(() => buildLabSections(metrics, SECTION_ORDER), [metrics]);

  const [showModal, setShowModal] = useState(false);
  const [selPreset, setSelPreset] = useState(0);
  const [valueText, setValueText] = useState("");
  const [dateText, setDateText] = useState(todayISO());
  const [saveErr, setSaveErr] = useState("");

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const openModal = () => {
    setSelPreset(0);
    setValueText("");
    setDateText(todayISO());
    setSaveErr("");
    setShowModal(true);
  };

  const handleSave = () => {
    const val = parseFloat(valueText.replace(",", "."));
    if (isNaN(val)) { setSaveErr("Bitte eine gültige Zahl eingeben."); return; }
    if (!dateText.match(/^\d{4}-\d{2}-\d{2}$/)) { setSaveErr("Datum im Format JJJJ-MM-TT eingeben."); return; }
    const preset = LAB_PRESETS[selPreset];
    addLabEntry({
      key: preset.key,
      label: preset.label,
      unit: preset.unit,
      value: val,
      date: dateText,
      metricKey: preset.metricKey,
      source: "manual",
    });
    setShowModal(false);
  };

  const connectCGM = useCallback(async (provider: "dexcom" | "abbott") => {
    const domain = process.env.EXPO_PUBLIC_DOMAIN ?? "";
    if (!domain) {
      Alert.alert("Nicht verfügbar", "CGM-Verbindung ist nur in der installierten App verfügbar.");
      return;
    }
    try {
      const token = await getToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`https://${domain}/api/health/oauth/url?provider=${provider}`, { headers });
      if (!res.ok) {
        Alert.alert("Fehler", "CGM-OAuth-URL konnte nicht abgerufen werden. Bitte erneut versuchen.");
        return;
      }
      const data = await res.json() as { url?: string };
      if (data.url) {
        await Linking.openURL(data.url);
      } else {
        Alert.alert("Nicht verfügbar", "OAuth-URL für diesen Anbieter ist noch nicht eingerichtet.");
      }
    } catch {
      Alert.alert("Fehler", "Verbindung fehlgeschlagen. Bitte Netzwerk prüfen und erneut versuchen.");
    }
  }, [getToken]);

  const grouped = useMemo(() => {
    const map = new Map<string, LabEntry[]>();
    for (const e of labEntries) {
      const arr = map.get(e.key) ?? [];
      arr.push(e);
      map.set(e.key, arr);
    }
    return map;
  }, [labEntries]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 80, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Lab Timeline
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Langfristiger Gesundheits-Verlauf — Vitalwerte aus dem Health Graph plus eigene Laborwerte.
        </Text>

        {/* Progress summary hero */}
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Feather name="trending-up" size={15} color={withAlpha("#FFFFFF", 0.7)} />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
              {summary.sinceLabel ? `Seit ${summary.sinceLabel}` : "Fortschritt"}
            </Text>
          </View>
          <View style={styles.heroGrid}>
            {summary.entries.map((e) => (
              <View key={e.key} style={styles.heroCell}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", letterSpacing: -0.4, fontVariant: ["tabular-nums"] }}>
                  {e.text}
                </Text>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: withAlpha("#FFFFFF", 0.7), marginTop: 2 }}>
                  {e.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Demo sections */}
        {sections.map((section) => {
          const meta = SECTION_META[section.category];
          return (
            <View key={section.category} style={{ marginTop: 26 }}>
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: -0.3 }}>
                  {meta.title}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 2 }}>
                  {meta.subtitle}
                </Text>
              </View>
              <View style={{ gap: 12 }}>
                {section.metrics.map((m) => (
                  <LabMetricCard
                    key={m.key}
                    metric={m}
                    attribution={attributeLabTrend(m.key, todayActions)}
                  />
                ))}
              </View>
            </View>
          );
        })}

        {/* ── CGM-Verbindung ─────────────────────────────────────────────── */}
        <View style={{ marginTop: 32 }}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: -0.3 }}>
            Kontinuierliche Glukose (CGM)
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 2, marginBottom: 14 }}>
            Echtzeitdaten von Dexcom oder Abbott LibreLink
          </Text>

          {!clinicalConsent ? (
            <View style={[styles.consentBanner, { borderColor: c.border, backgroundColor: c.surface }]}>
              <Feather name="lock" size={18} color={c.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                  Datenschutz: Klinische Daten (Block M)
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 3, lineHeight: 18 }}>
                  Aktiviere „Klinische Daten" in den Einstellungen um CGM, Laborwerte und EKG zu verknüpfen.
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {(["dexcom", "abbott"] as const).map((provider) => (
                <View key={provider} style={[styles.cgmCard, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        {provider === "dexcom" ? "Dexcom G7 / G6" : "Abbott FreeStyle Libre"}
                      </Text>
                      <View style={[styles.demoBadge, { backgroundColor: c.border }]}>
                        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.secondary }}>DEMO</Text>
                      </View>
                    </View>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 3 }}>
                      {provider === "dexcom"
                        ? "OAuth 2.0 · mg/dL · 5-Minuten-Intervall"
                        : "LibreLinkUp API · mmol/L → mg/dL · 15-Min-Scan"}
                    </Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [
                      styles.connectBtn,
                      { backgroundColor: c.ink, opacity: pressed ? 0.75 : 1 },
                    ]}
                    onPress={() => connectCGM(provider)}
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" }}>Verbinden</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* ── Meine Laborwerte ──────────────────────────────────────────── */}
        <View style={{ marginTop: 32 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
            <View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: -0.3 }}>
                Meine Laborwerte
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 2 }}>
                {clinicalConsent ? "Echte Messwerte · wird sicher gespeichert" : "Echte Messwerte aus deinem Blutbild"}
              </Text>
            </View>
            <Pressable
              onPress={openModal}
              style={({ pressed }) => [
                styles.addBtn,
                { backgroundColor: c.ink, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Feather name="plus" size={16} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Eintrag</Text>
            </Pressable>
          </View>

          {labEntries.length === 0 ? (
            <View style={[styles.emptyBox, { borderColor: c.border, backgroundColor: c.surface }]}>
              <Feather name="activity" size={22} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.secondary, marginTop: 10 }}>
                Noch keine Einträge
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 4, textAlign: "center", lineHeight: 18 }}>
                Tippe auf „Eintrag" um echte Laborwerte aus deinem Blutbild einzutragen.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10, marginTop: 8 }}>
              {LAB_PRESETS.filter((p) => grouped.has(p.key)).map((p) => {
                const entries = grouped.get(p.key)!.slice().sort((a, b) => b.date.localeCompare(a.date));
                return (
                  <View key={p.key} style={[styles.metricGroup, { borderColor: c.border, backgroundColor: c.surface }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{p.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>{p.unit}</Text>
                    </View>
                    {entries.map((e) => (
                      <View key={e.id} style={[styles.entryRow, { borderColor: c.border }]}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, fontVariant: ["tabular-nums"] }}>
                              {e.value} <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary }}>{e.unit}</Text>
                            </Text>
                            {(e as LabEntry & { source?: string }).source && (e as LabEntry & { source?: string }).source !== "manual" ? (
                              <View style={[styles.realBadge, { backgroundColor: c.border }]}>
                                <Feather name="check" size={9} color={c.secondary} />
                                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 9, color: c.secondary }}>
                                  {(e as LabEntry & { source?: string }).source?.replace("_", " ").toUpperCase()}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                            {formatEntryDate(e.date)}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => removeLabEntry(e.id)}
                          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 6 })}
                          hitSlop={8}
                        >
                          <Feather name="trash-2" size={15} color={c.tertiary} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                );
              })}
              {/* Custom keys not in presets */}
              {[...grouped.entries()]
                .filter(([key]) => !LAB_PRESETS.find((p) => p.key === key))
                .map(([key, entries]) => (
                  <View key={key} style={[styles.metricGroup, { borderColor: c.border, backgroundColor: c.surface }]}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, marginBottom: 8 }}>
                      {entries[0].label}
                    </Text>
                    {entries.slice().sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
                      <View key={e.id} style={[styles.entryRow, { borderColor: c.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, fontVariant: ["tabular-nums"] }}>
                            {e.value} <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary }}>{e.unit}</Text>
                          </Text>
                          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                            {formatEntryDate(e.date)}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => removeLabEntry(e.id)}
                          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 6 })}
                          hitSlop={8}
                        >
                          <Feather name="trash-2" size={15} color={c.tertiary} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ))}
            </View>
          )}
        </View>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 24, lineHeight: 16 }}>
          Demo-Werte (Vitalwerte, Körper, Laborwerte oben) sind deterministische Richtwerte. Eigene Einträge sind echte Messwerte.{"\n"}
          FoodLoop ersetzt keine ärztliche Diagnose.
        </Text>
      </ScrollView>

      {/* ── Add entry modal ─────────────────────────────────────────────── */}
      <Modal visible={showModal} animationType="slide" transparent presentationStyle="pageSheet" onRequestClose={() => setShowModal(false)}>
        <View style={{ flex: 1, backgroundColor: c.background }}>
          <View style={[styles.modalHeader, { borderColor: c.border, paddingTop: insets.top + 16 }]}>
            <Pressable onPress={() => setShowModal(false)} style={{ padding: 4 }} hitSlop={8}>
              <Feather name="x" size={22} color={c.ink} />
            </Pressable>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>Laborwert eintragen</Text>
            <View style={{ width: 30 }} />
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 60 }} showsVerticalScrollIndicator={false}>
            {clinicalConsent && (
              <View style={[styles.serverBadge, { borderColor: c.border, backgroundColor: c.surface }]}>
                <Feather name="cloud" size={13} color={c.secondary} />
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, flex: 1 }}>
                  Wird verschlüsselt auf FoodLoop-Servern gespeichert (Block M aktiv)
                </Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: c.ink, marginTop: clinicalConsent ? 16 : 0 }]}>Messgröße</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {LAB_PRESETS.map((p, i) => {
                const active = selPreset === i;
                return (
                  <Pressable
                    key={p.key}
                    onPress={() => setSelPreset(i)}
                    style={[styles.presetChip, { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border }]}
                  >
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: active ? "#fff" : c.ink }}>
                      {p.label}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: active ? "rgba(255,255,255,0.7)" : c.tertiary }}>
                      {p.unit}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.hintBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Feather name="info" size={13} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, flex: 1 }}>
                {LAB_PRESETS[selPreset].hint}
              </Text>
            </View>

            <Text style={[styles.fieldLabel, { color: c.ink, marginTop: 20 }]}>Wert ({LAB_PRESETS[selPreset].unit})</Text>
            <TextInput
              value={valueText}
              onChangeText={(t) => { setValueText(t); setSaveErr(""); }}
              keyboardType="decimal-pad"
              placeholder={`z. B. ${selPreset === 0 ? "38" : selPreset === 1 ? "95" : "90"}`}
              placeholderTextColor={c.tertiary}
              style={[styles.input, { borderColor: c.borderStrong, backgroundColor: c.surface, color: c.ink }]}
            />

            <Text style={[styles.fieldLabel, { color: c.ink, marginTop: 16 }]}>Datum (JJJJ-MM-TT)</Text>
            <TextInput
              value={dateText}
              onChangeText={(t) => { setDateText(t); setSaveErr(""); }}
              placeholder="z. B. 2026-06-15"
              placeholderTextColor={c.tertiary}
              style={[styles.input, { borderColor: c.borderStrong, backgroundColor: c.surface, color: c.ink }]}
            />

            {saveErr ? (
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.ink, marginTop: 10 }}>{saveErr}</Text>
            ) : null}

            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.saveBtn, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1, marginTop: 24 }]}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" }}>Eintrag speichern</Text>
            </Pressable>

            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 14, lineHeight: 16 }}>
              Gespeicherte Werte dienen nur als persönliche Referenz und stellen keine ärztliche Diagnose dar.
            </Text>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: 18, borderRadius: 24, padding: 18 },
  heroGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 14 },
  heroCell: { width: "50%", paddingVertical: 8 },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20 },
  emptyBox: { alignItems: "center", borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 28, marginTop: 8 },
  metricGroup: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16 },
  entryRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  fieldLabel: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  hintBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, marginTop: 10 },
  presetChip: { flexDirection: "column", alignItems: "flex-start", paddingHorizontal: 12, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, gap: 2 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontFamily: "Inter_400Regular", fontSize: 16, marginTop: 8 },
  saveBtn: { borderRadius: 16, paddingVertical: 16, alignItems: "center" },
  consentBanner: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16 },
  cgmCard: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16 },
  connectBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14 },
  demoBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  realBadge: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  serverBadge: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 },
});
