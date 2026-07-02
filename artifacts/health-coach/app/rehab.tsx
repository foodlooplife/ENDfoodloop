import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Callout, Sparkline, StatGrid, StatusPill } from "@/components/pillars/parts";
import { RehabTimeline } from "@/components/rehab/RehabTimeline";
import { Badge, Card, PrimaryButton, ProgressBar, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  PHASE_ORDER,
  REHAB_TYPES,
  currentPhase,
  latestEntry,
  loadClearance,
  mobilitySeries,
  painSeries,
  rehabDailyRecommendation,
  rehabExercises,
  rehabOverload,
  symmetrySeries,
} from "@/lib/rehabEngine";
import type { RehabType } from "@/lib/types";

/** Subtract `weeks` whole weeks from a YYYY-MM-DD date, returning YYYY-MM-DD. */
function isoMinusWeeks(todayISO: string, weeks: number): string {
  const t = Date.parse(`${todayISO}T00:00:00Z`);
  const d = new Date(t - weeks * 7 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

const DATE_PRESETS: { label: string; weeks: number }[] = [
  { label: "Diese Woche", weeks: 0 },
  { label: "Vor 2 Wochen", weeks: 2 },
  { label: "Vor 4 Wochen", weeks: 4 },
  { label: "Vor 8 Wochen", weeks: 8 },
  { label: "Vor 12 Wochen", weeks: 12 },
  { label: "Vor 6 Monaten", weeks: 26 },
];

export default function RehabScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { rehabCase, rehabEntries, today, score, startRehabCase, endRehabCase, seedRehabDemo } =
    useFoodLoop();

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  if (!rehabCase || !rehabCase.active) {
    return (
      <RehabSetup
        topPad={topPad}
        bottomPad={bottomPad}
        todayISO={today.date}
        onStart={startRehabCase}
        onSeedDemo={seedRehabDemo}
      />
    );
  }

  // ---- Dashboard for the active case ----
  const last = latestEntry(rehabEntries, today.date);
  const cur = currentPhase(rehabCase, last, today.date);
  const daily = rehabDailyRecommendation({
    caseType: rehabCase.type,
    entry: last,
    recoverScore: score.pillars.recover.score,
  });
  const clearance = loadClearance(daily);
  const overload = rehabOverload(rehabEntries, today.date);
  const exercises = rehabExercises(cur.phase.key);
  const pains = painSeries(rehabEntries);
  const mobs = mobilitySeries(rehabEntries);
  const syms = symmetrySeries(rehabEntries);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 120,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="activity" size={16} color={c.secondary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary, letterSpacing: 1, textTransform: "uppercase" }}>
            Reha-Modus
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5, marginTop: 6 }}>
          {rehabCase.label}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 4 }}>
          {rehabCase.bodyArea} · seit {cur.weeks} {cur.weeks === 1 ? "Woche" : "Wochen"}
        </Text>

        <View style={{ marginTop: 14 }}>
          <ScoreConnectionBadge pillar="recover" text="Reha-Fortschritt wirkt auf deine Recover-Säule" />
        </View>

        {/* Daily recommendation hero */}
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: withAlpha("#FFFFFF", 0.7), letterSpacing: 0.5, textTransform: "uppercase" }}>
              FoodLoop empfiehlt heute
            </Text>
            <View style={{ backgroundColor: withAlpha("#FFFFFF", 0.16), paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" }}>
                Last bis {daily.loadCap} %
              </Text>
            </View>
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", marginTop: 10, letterSpacing: -0.3 }}>
            {daily.headline}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: withAlpha("#FFFFFF", 0.8), marginTop: 6, lineHeight: 20 }}>
            {daily.rationale}
          </Text>
          <View style={{ height: 14 }} />
          <Pressable
            onPress={() => router.push("/rehab-entry")}
            style={({ pressed }) => [
              styles.darkBtn,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Feather name="edit-3" size={16} color={c.ink} />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
              {last && last.date === today.date ? "Tageswerte aktualisieren" : "Heute erfassen"}
            </Text>
          </Pressable>
        </Card>

        {/* Overload warning */}
        {overload.warn ? (
          <Card style={{ marginTop: 14, borderColor: c.ink, borderWidth: 1.5 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Feather name="alert-triangle" size={18} color={c.ink} />
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                {overload.title}
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 8, lineHeight: 19 }}>
              {overload.detail}
            </Text>
            <View style={{ gap: 6, marginTop: 10 }}>
              {overload.factors.map((f) => (
                <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Feather name="arrow-up-right" size={13} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>{f.label}</Text>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        {/* Load clearance */}
        <SectionTitle text="Belastungsfreigabe" />
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>{clearance.label}</Text>
            <Badge label={`Stufe ${clearance.level}/4`} color={c.ink} />
          </View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 6, lineHeight: 19 }}>
            {clearance.detail}
          </Text>
          <View style={{ marginTop: 12 }}>
            <ProgressBar value={clearance.loadCap} color={c.ink} />
          </View>
        </Card>

        {/* Current phase + criteria */}
        <SectionTitle text="Phase & Return-to-Sport" />

        {/* Horizontal phase timeline */}
        <Card>
          <RehabTimeline cur={cur} />
        </Card>

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>{cur.phase.label}</Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>{cur.phase.weeks}</Text>
          </View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 6, lineHeight: 19 }}>
            {cur.phase.focus}
          </Text>
          <View style={{ marginTop: 12 }}>
            <ProgressBar value={cur.progressPct} color={c.ink} />
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 6 }}>
              {cur.progressPct}% des Zeitfensters · Phase {cur.index + 1}/5
            </Text>
          </View>
          {cur.gated && cur.gateReason ? (
            <View style={{ marginTop: 12 }}>
              <Callout icon="shield" text={cur.gateReason} />
            </View>
          ) : null}

          {/* Phase criteria for active phase */}
          {cur.phase.criteria.length > 0 ? (
            <View style={{ marginTop: 12, gap: 4 }}>
              {cur.phase.criteria.map((criterion) => (
                <View key={criterion} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <Feather name="check" size={12} color={c.secondary} style={{ marginTop: 2 }} />
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.secondary, flex: 1, lineHeight: 18 }}>
                    {criterion}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {/* Progress charts */}
        <SectionTitle text="Verlauf" />
        <Card>
          {rehabEntries.length > 1 ? (
            <View style={{ gap: 16 }}>
              <ChartRow label="Schmerz (0–10)" value={last ? `${last.pain}` : "–"} data={pains} c={c} />
              <ChartRow label="Beweglichkeit (%)" value={last ? `${last.mobility}` : "–"} data={mobs} c={c} />
              <ChartRow label="Kraftsymmetrie (%)" value={last ? `${last.symmetry}` : "–"} data={syms} c={c} />
            </View>
          ) : (
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
              Erfasse mindestens zwei Tageslogs, um deinen Verlauf zu sehen. FoodLoop empfiehlt, täglich kurz zu protokollieren.
            </Text>
          )}
        </Card>

        {/* Today values */}
        {last ? (
          <>
            <SectionTitle text="Zuletzt erfasst" />
            <Card>
              <StatGrid
                items={[
                  { label: "Schmerz", value: `${last.pain}/10` },
                  { label: "Schwellung", value: `${last.swelling}/4` },
                  { label: "Beweglichkeit", value: `${last.mobility}%` },
                  { label: "Symmetrie", value: `${last.symmetry}%` },
                ]}
              />
            </Card>
          </>
        ) : null}

        {/* Exercises for the phase */}
        <SectionTitle text={`Übungen · ${cur.phase.label}`} />
        <Card>
          <View style={{ gap: 12 }}>
            {exercises.map((ex, i) => (
              <View key={ex.name} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <View style={[styles.exNum, { borderColor: c.borderStrong }]}>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink }}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>{ex.name}</Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>{ex.detail}</Text>
                </View>
              </View>
            ))}
          </View>
          <View style={{ marginTop: 14 }}>
            <Callout icon="info" text="Dos & Don'ts heute: " />
          </View>
          <View style={{ gap: 6, marginTop: 10 }}>
            {daily.dos.map((d) => (
              <View key={d} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <Feather name="check" size={14} color={c.ink} style={{ marginTop: 2 }} />
                <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: c.ink, lineHeight: 19 }}>{d}</Text>
              </View>
            ))}
            {daily.donts.map((d) => (
              <View key={d} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <Feather name="x" size={14} color={c.tertiary} style={{ marginTop: 2 }} />
                <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>{d}</Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Connect physio link */}
        <SectionTitle text="Begleitung" />
        <Pressable onPress={() => router.push("/(tabs)/discover")}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={[styles.linkIcon, { backgroundColor: c.surfaceSunken }]}>
              <Feather name="users" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Physio & Recovery in Connect
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>
                Passende Partner für deine Reha finden
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={c.tertiary} />
          </Card>
        </Pressable>

        {/* Report + end */}
        <View style={{ height: 22 }} />
        <PrimaryButton label="Fortschrittsbericht ansehen" icon="file-text" onPress={() => router.push("/rehab-report")} color={c.ink} />
        <Pressable onPress={endRehabCase} style={{ marginTop: 14, alignItems: "center" }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>
            Reha-Fall abschließen
          </Text>
        </Pressable>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 18, lineHeight: 16 }}>
          FoodLoop stellt keine Diagnose und ersetzt keine ärztliche oder physiotherapeutische Behandlung. Bei anhaltenden Beschwerden bitte ärztlich abklären.
        </Text>

        <CoreNavBar homeLabel="Zurück zum Tagesplan" />
      </ScrollView>
    </View>
  );
}

// ---------- setup sub-view ----------

function RehabSetup({
  topPad,
  bottomPad,
  todayISO,
  onStart,
  onSeedDemo,
}: {
  topPad: number;
  bottomPad: number;
  todayISO: string;
  onStart: ReturnType<typeof useFoodLoop>["startRehabCase"];
  onSeedDemo: () => void;
}) {
  const c = useColors();
  const router = useRouter();
  const [type, setType] = useState<RehabType | null>(null);
  const [weeks, setWeeks] = useState<number | null>(null);

  const meta = useMemo(() => REHAB_TYPES.find((t) => t.type === type) ?? null, [type]);
  const canStart = !!type && weeks !== null && !!meta;

  const start = () => {
    if (!canStart || !meta || weeks === null) return;
    onStart({
      type: meta.type,
      label: meta.label,
      bodyArea: meta.bodyArea,
      injuryDate: isoMinusWeeks(todayISO, weeks),
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 120, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="activity" size={16} color={c.secondary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary, letterSpacing: 1, textTransform: "uppercase" }}>
            Reha-Modus
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5, marginTop: 6 }}>
          Reha nach Verletzung oder OP
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          FoodLoop begleitet deine Genesung mit täglichen Empfehlungen, einem Phasenplan und Überlastungs-Warnungen. Wir stellen keine Diagnose — bitte stets ärztlich abklären.
        </Text>

        <SectionTitle text="Art der Verletzung / OP" />
        <View style={{ gap: 10 }}>
          {REHAB_TYPES.map((t) => {
            const active = type === t.type;
            return (
              <Pressable key={t.type} onPress={() => setType(t.type)}>
                <Card
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                    borderColor: active ? c.ink : c.border,
                    borderWidth: active ? 1.5 : StyleSheet.hairlineWidth,
                  }}
                >
                  <View style={[styles.linkIcon, { backgroundColor: active ? c.ink : c.surfaceSunken }]}>
                    <Feather name={t.icon as never} size={18} color={active ? "#fff" : c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>{t.label}</Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2 }}>{t.blurb}</Text>
                  </View>
                  <View style={[styles.radio, { borderColor: active ? c.ink : c.borderStrong }]}>
                    {active ? <View style={[styles.radioDot, { backgroundColor: c.ink }]} /> : null}
                  </View>
                </Card>
              </Pressable>
            );
          })}
        </View>

        <SectionTitle text="Wann war die Verletzung / OP?" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {DATE_PRESETS.map((p) => {
            const active = weeks === p.weeks;
            return (
              <Pressable
                key={p.label}
                onPress={() => setWeeks(p.weeks)}
                style={[
                  styles.dateChip,
                  { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border },
                ]}
              >
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: active ? "#fff" : c.secondary }}>
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ height: 28 }} />
        <PrimaryButton
          label="Reha-Modus aktivieren"
          icon="play-circle"
          onPress={start}
          color={canStart ? c.ink : c.tertiary}
        />

        {/* Demo seed button — starts a pre-filled ACL demo case instantly */}
        <Pressable
          onPress={onSeedDemo}
          accessibilityRole="button"
          accessibilityLabel="Demo-Reha starten"
          style={({ pressed }) => ({
            marginTop: 10,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: c.border,
            paddingVertical: 14,
            alignItems: "center",
            opacity: pressed ? 0.7 : 1,
            backgroundColor: c.surface,
          })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Feather name="zap" size={14} color={c.secondary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>
              Demo-Reha starten (ACL, 8 Wochen post-OP)
            </Text>
          </View>
        </Pressable>

        <Pressable onPress={() => router.back()} style={{ marginTop: 14, alignItems: "center" }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>Abbrechen</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

// ---------- small helpers ----------

function SectionTitle({ text }: { text: string }) {
  const c = useColors();
  return (
    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3, marginTop: 24, marginBottom: 12 }}>
      {text}
    </Text>
  );
}

function ChartRow({
  label,
  value,
  data,
  c,
}: {
  label: string;
  value: string;
  data: number[];
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>{label}</Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"] }}>{value}</Text>
      </View>
      <Sparkline data={data} height={48} />
    </View>
  );
}

const styles = StyleSheet.create({
  darkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingVertical: 14,
    borderRadius: 14,
  },
  phaseDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  exNum: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: { width: 11, height: 11, borderRadius: 6 },
  dateChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
