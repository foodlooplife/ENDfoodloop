import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  MODE_META,
  OVERRIDE_OPTIONS,
  REFLECTION_QUESTION,
  formatDuration,
  formatMinute,
  minuteOfDay,
  overrideReasonLabel,
  recoveryGate,
  recoveryStrain,
  windowState,
} from "@/lib/recoveryMode";
import type { RecoveryMode, RecoveryOverrideReason } from "@/lib/types";

const MODES: RecoveryMode[] = ["soft", "focus", "strict"];
const STEP_MIN = 15;

export default function RecoveryScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    history,
    today,
    score,
    recoveryConfig,
    recoveryLogs,
    setRecoveryEnabled,
    setRecoveryMode,
    setRecoveryWindow,
    keepRecoveryWindow,
    overrideRecoveryWindow,
    clearTodayRecoveryLog,
  } = useFoodLoop();

  // Strain + window + gate are deterministic from current state.
  const nowMinute = useMemo(() => minuteOfDay(), []);
  const strain = useMemo(
    () => recoveryStrain(history, score.pillars.recover.score),
    [history, score.pillars.recover.score],
  );
  const window = useMemo(
    () => windowState(recoveryConfig, nowMinute),
    [recoveryConfig, nowMinute],
  );
  const todayLog = useMemo(
    () => recoveryLogs.find((l) => l.date === today.date) ?? null,
    [recoveryLogs, today.date],
  );
  const gate = useMemo(
    () => recoveryGate(recoveryConfig, strain, window, todayLog),
    [recoveryConfig, strain, window, todayLog],
  );

  // Strict-mode reflection sheet state.
  const [reflecting, setReflecting] = useState(false);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const onOpenAnyway = () => {
    if (recoveryConfig.mode === "strict") {
      setReflecting(true);
    } else {
      // Focus: a conscious override with a neutral default reason.
      overrideRecoveryWindow("kurz");
    }
  };

  const onReflectionChoice = (reason: RecoveryOverrideReason) => {
    overrideRecoveryWindow(reason, REFLECTION_QUESTION);
    setReflecting(false);
  };

  const shiftStart = (delta: number) =>
    setRecoveryWindow(recoveryConfig.startMinute + delta, recoveryConfig.endMinute);
  const shiftEnd = (delta: number) =>
    setRecoveryWindow(recoveryConfig.startMinute, recoveryConfig.endMinute + delta);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Recovery Mode
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Ein abendlicher In-App-Schutz, der dich bewusster herunterfahren lässt.
          Kein System-Blocker — du bleibst immer in Kontrolle.
        </Text>

        {/* Master switch */}
        <Pressable onPress={() => setRecoveryEnabled(!recoveryConfig.enabled)} style={{ marginTop: 18 }}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
              <Feather name="shield" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                Recovery Mode {recoveryConfig.enabled ? "aktiv" : "aus"}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>
                {recoveryConfig.enabled
                  ? "Schutz greift automatisch im Fenster"
                  : "Immer Opt-in — du entscheidest"}
              </Text>
            </View>
            <View style={[styles.toggle, { backgroundColor: recoveryConfig.enabled ? c.ink : c.surfaceSunken }]}>
              <View
                style={[
                  styles.knob,
                  { backgroundColor: c.surface, alignSelf: recoveryConfig.enabled ? "flex-end" : "flex-start" },
                ]}
              />
            </View>
          </Card>
        </Pressable>

        {recoveryConfig.enabled ? (
          <>
            {/* Strain status */}
            <SectionLabel c={c} title="Erholungsbedarf heute" />
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View style={[styles.strainRing, { borderColor: withAlpha(c.ink, 0.16) }]}>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, fontVariant: ["tabular-nums"] }}>
                    {strain.score}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    {strain.headline}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 3, lineHeight: 18 }}>
                    {strain.reason}
                  </Text>
                </View>
              </View>

              {/* Active factors */}
              <View style={{ marginTop: 14, gap: 8 }}>
                {strain.factors
                  .filter((f) => f.active)
                  .slice(0, 4)
                  .map((f) => (
                    <View key={f.key} style={styles.factorRow}>
                      <Feather name="alert-circle" size={14} color={c.secondary} />
                      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
                        {f.label}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                        {f.detail}
                      </Text>
                    </View>
                  ))}
                {strain.factors.every((f) => !f.active) ? (
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary }}>
                    Keine erhöhten Belastungsmarker — gönn dir trotzdem einen ruhigen Abend.
                  </Text>
                ) : null}
              </View>
            </Card>

            {/* Mode selector */}
            <SectionLabel c={c} title="Modus" />
            <View style={{ gap: 10 }}>
              {MODES.map((m) => {
                const meta = MODE_META[m];
                const active = recoveryConfig.mode === m;
                return (
                  <Pressable key={m} onPress={() => setRecoveryMode(m)}>
                    <Card
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 14,
                        borderWidth: active ? 1.5 : StyleSheet.hairlineWidth,
                        borderColor: active ? c.ink : c.border,
                      }}
                    >
                      <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, active ? 0.1 : 0.05) }]}>
                        <Feather name={meta.icon as any} size={18} color={active ? c.ink : c.secondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                          {meta.label}
                        </Text>
                        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>
                          {meta.tagline}
                        </Text>
                      </View>
                      {active ? <Feather name="check-circle" size={20} color={c.ink} /> : null}
                    </Card>
                  </Pressable>
                );
              })}
            </View>

            {/* Window steppers */}
            <SectionLabel c={c} title="Recovery-Fenster" />
            <Card style={{ gap: 4 }}>
              <Stepper
                c={c}
                label="Start"
                value={formatMinute(recoveryConfig.startMinute)}
                onMinus={() => shiftStart(-STEP_MIN)}
                onPlus={() => shiftStart(STEP_MIN)}
              />
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: 6 }} />
              <Stepper
                c={c}
                label="Ende"
                value={formatMinute(recoveryConfig.endMinute)}
                onMinus={() => shiftEnd(-STEP_MIN)}
                onPlus={() => shiftEnd(STEP_MIN)}
              />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 10, lineHeight: 17 }}>
                {window.label}
              </Text>
            </Card>

            {/* Tonight's gate / demo */}
            <SectionLabel c={c} title="Heute Abend" />
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Feather
                  name={window.active ? "moon" : "sun"}
                  size={18}
                  color={c.ink}
                />
                <Text style={{ flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                  {gate.title}
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 8, lineHeight: 19 }}>
                {gate.body}
              </Text>

              {todayLog ? (
                <View style={{ marginTop: 14 }}>
                  <View style={[styles.logChip, { backgroundColor: c.surfaceSunken }]}>
                    <Feather
                      name={todayLog.outcome === "kept" ? "check" : "log-out"}
                      size={14}
                      color={c.ink}
                    />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
                      {todayLog.outcome === "kept"
                        ? "Recovery-Fenster eingehalten — Mind & Erholung profitieren"
                        : `Bewusster Override · ${overrideReasonLabel(todayLog.reason!)}`}
                    </Text>
                  </View>
                  <Pressable onPress={clearTodayRecoveryLog} style={{ marginTop: 10, alignSelf: "flex-start" }}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                      Entscheidung zurücksetzen
                    </Text>
                  </Pressable>
                </View>
              ) : reflecting ? (
                <View style={{ marginTop: 16 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, lineHeight: 20 }}>
                    {REFLECTION_QUESTION}
                  </Text>
                  <View style={{ gap: 8, marginTop: 12 }}>
                    {OVERRIDE_OPTIONS.map((o) => (
                      <Pressable
                        key={o.reason}
                        onPress={() => onReflectionChoice(o.reason)}
                        style={[styles.reasonRow, { borderColor: c.border, backgroundColor: c.surface }]}
                      >
                        <Feather name={o.icon as any} size={16} color={c.ink} />
                        <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink }}>
                          {o.label}
                        </Text>
                        <Feather name="chevron-right" size={16} color={c.tertiary} />
                      </Pressable>
                    ))}
                    <Pressable onPress={() => setReflecting(false)} style={{ marginTop: 4, alignSelf: "center" }}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                        Abbrechen — im Recovery Mode bleiben
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : window.active ? (
                <View style={{ marginTop: 16, gap: 10 }}>
                  <PrimaryButton
                    label="Recovery-Fenster einhalten"
                    icon="moon"
                    onPress={keepRecoveryWindow}
                    color={c.ink}
                  />
                  {!gate.allowsDirectOpen ? (
                    <Pressable onPress={onOpenAnyway} style={{ alignSelf: "center", paddingVertical: 6 }}>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>
                        {recoveryConfig.mode === "strict"
                          ? "Trotzdem öffnen (mit Reflexion)"
                          : "Bewusst trotzdem öffnen"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={{ marginTop: 16 }}>
                  <PrimaryButton
                    label="Recovery-Fenster jetzt einhalten"
                    icon="moon"
                    onPress={keepRecoveryWindow}
                    color={c.ink}
                  />
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 8, textAlign: "center" }}>
                    Demo: löst den Fenster-Effekt unabhängig von der Uhrzeit aus.
                  </Text>
                </View>
              )}
            </Card>

            {/* Score-effect explainer */}
            <Card style={{ marginTop: 18, backgroundColor: c.surfaceSunken }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Feather name="info" size={15} color={c.secondary} />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                  Wie es den Score beeinflusst
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 8, lineHeight: 19 }}>
                Ein eingehaltenes Fenster zählt heute als bewusste Abend-Routine und
                stärkt ehrlich Mind (Regelmäßigkeit & Lifestyle); die Erholung wirkt am
                nächsten Morgen leicht auf Recover. Ein bewusster Override ist neutral —
                kein Punktabzug, nur dokumentiert.
              </Text>
            </Card>
          </>
        ) : (
          <Card style={{ marginTop: 18, backgroundColor: c.surfaceSunken }}>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
              Aktiviere den Recovery Mode, um abends bewusster herunterzufahren. Du legst
              Fenster und Modus selbst fest — der Schutz bleibt immer in-app und opt-in.
            </Text>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

function SectionLabel({ c, title }: { c: ReturnType<typeof useColors>; title: string }) {
  return (
    <Text
      style={{
        fontFamily: "Inter_700Bold",
        fontSize: 12,
        letterSpacing: 1,
        textTransform: "uppercase",
        color: c.tertiary,
        marginTop: 26,
        marginBottom: 12,
      }}
    >
      {title}
    </Text>
  );
}

function Stepper({
  c,
  label,
  value,
  onMinus,
  onPlus,
}: {
  c: ReturnType<typeof useColors>;
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>{label}</Text>
      <Pressable
        onPress={onMinus}
        style={[styles.stepBtn, { borderColor: c.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${label} verringern`}
      >
        <Feather name="minus" size={16} color={c.ink} />
      </Pressable>
      <Text
        style={{
          fontFamily: "Inter_700Bold",
          fontSize: 17,
          color: c.ink,
          fontVariant: ["tabular-nums"],
          width: 72,
          textAlign: "center",
        }}
      >
        {value}
      </Text>
      <Pressable
        onPress={onPlus}
        style={[styles.stepBtn, { borderColor: c.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${label} erhöhen`}
      >
        <Feather name="plus" size={16} color={c.ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: "center" },
  knob: { width: 22, height: 22, borderRadius: 11 },
  strainRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  factorRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
});
