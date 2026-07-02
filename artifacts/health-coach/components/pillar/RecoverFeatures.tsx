import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  BulletList,
  Callout,
  FeatureSection,
  RangeMeter,
  StackedBar,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor } from "@/components/viz";
import { LockedFeatureCard } from "@/components/LockedFeatureCard";
import { InfoIcon } from "@/components/GlossarySheet";
import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import type { SleepLog } from "@/lib/types";
import {
  biohackingLibrary,
  caffeineModel,
  computeWakeWindow,
  hrvFingerprint,
  protocolEffectEstimate,
  recoveryConnections,
  recoveryReadiness,
  sleepArchitecture,
  sleepRootCause,
  windDownPlan,
} from "@/lib/pillarEngines";
import { protocolProvider } from "@/lib/providers";
import type { DayMetrics, ScoreResult } from "@/lib/types";
import { styles } from "./pillarStyles";
import { fmtH } from "./pillarUtils";

type PillarView = "plan" | "track" | "insights";

// ============================================================
// RECOVER features
// ============================================================
// Feature Assignment Notes — strict tab responsibility for the Recover pillar:
//
// Plan (future-oriented content only):
//   - Protokoll-Player-CTA — starts the recommended recovery protocol.
//   - Abend-Wind-Down — tonight's routine steps up to bedtime.
//   - Smart-Alarm — tomorrow's recommended wake window.
//   - Schlafroutine — consistency recommendation for upcoming nights.
//   - Recovery mit Begleitung — future Connect sessions/partners.
//   - Koffein-Timing — today's caffeine cutoff recommendation.
//   - Biohacking-Bibliothek — recommended protocols to do next.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Schlaf & Readiness — MOVED from Messen: explains readiness from measured
//     data (why, what's different, 14-day RHR corridor); analysis, not recording.
//   - Feedback-Schleife — MOVED from Messen: explains the effect of the last
//     completed protocol on tomorrow's score.
//   - Schlafphasen-Analyse — MOVED from Messen: sleep-stage breakdown analysis.
//   - Schlaf-Ursachenanalyse — MOVED from Messen: root-cause factor analysis.
//   - HRV-Fingerabdruck — MOVED from Messen: HRV baseline-deviation analysis.
//   - Verbindungen zu anderen Pillars — MOVED from Plan: explains cross-pillar
//     correlations (sleep ↔ fuel/move); pure analysis.
//
// Messen / Track (recording actions only):
//   - SleepTracker — manueller Schlaf-Eintrag (Zubettgeh-/Aufwachzeit + Nickerchen);
//     überschreibt today.sleepDuration deterministisch über den Context → Recover-Score.
//
// Bibliothek & Verlauf: unchanged.
export function RecoverFeatures({
  view,
  today,
  history,
  recoverScore,
}: {
  view: PillarView;
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const { protocolCompletions } = useFoodLoop();
  const arch = sleepArchitecture(today);
  const cause = sleepRootCause(today, history);
  const hrv = hrvFingerprint(today, history);
  const caf = caffeineModel(today, recoverScore);
  const hacks = biohackingLibrary(recoverScore);
  const readiness = recoveryReadiness(today, history, recoverScore);
  const wind = windDownPlan(today, recoverScore, history);
  const wakeWindow = computeWakeWindow(history);
  const links = recoveryConnections(today, history);
  const recoProtoId = recoverScore < 55 ? "pr-nsdr-reset" : "pr-wind-down";

  const lastDone = [...protocolCompletions]
    .filter((p) => p.pillar === "recover")
    .sort((a, b) => b.at - a.at)[0];
  const lastProto = lastDone ? protocolProvider.get(lastDone.protocolId) : undefined;
  const lastEffect = lastProto ? protocolEffectEstimate(lastProto) : undefined;

  const shades = { deep: c.g1, rem: c.g4, light: c.g6, awake: c.g7 };
  const plan = view === "plan";
  const insights = view === "insights";
  const track = view === "track";

  return (
    <>
      {track && (
        <SleepTracker today={today} />
      )}
      {insights && (
      <>
      <FeatureSection
        icon="sunrise"
        title="Schlaf & Readiness"
        summary={`Readiness ${readiness.band} · Recover ${readiness.recoverScore}`}
        defaultOpen
      >
        <StatGrid
          items={[
            { label: "Schlaf gestern", value: fmtH(readiness.lastNightMin) },
            { label: "Schlafschuld (7T)", value: fmtH(readiness.sleepDebtMin) },
            { label: "Ruhepuls", value: `${readiness.rhrToday} bpm` },
            { label: "Ø Ruhepuls", value: `${readiness.rhrBaseline} bpm` },
            { label: "Δ Ruhepuls", value: `${readiness.rhrDelta > 0 ? "+" : ""}${readiness.rhrDelta} bpm` },
            { label: "Konsistenz", value: `${readiness.consistency}/100` },
          ]}
        />
        <Callout emphasis icon="info" text={readiness.why} />
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 10 }]}>Was heute anders ist</Text>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{readiness.different}</Text>
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 10 }]}>Was du morgen früh misst</Text>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{readiness.measureTomorrow}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 14 }}>
          <Text style={[styles.captionText, { color: c.tertiary }]}>Ruhepuls · 14 Tage</Text>
          <InfoIcon glossaryId="resting_hr" size={11} />
        </View>
        <MetricCorridor data={history.slice(-14).map((d) => d.restingHR)} unit="bpm" />
      </FeatureSection>

      {lastDone && lastProto && lastEffect ? (
        <FeatureSection
          icon="repeat"
          title="Feedback-Schleife"
          summary={lastDone.date === today.date ? "Heute abgeschlossen" : "Aus den letzten Tagen"}
          defaultOpen
        >
          <Callout
            icon="check"
            text={`${lastProto.title} ${lastDone.date === today.date ? "heute" : `am ${lastDone.date}`} abgeschlossen.`}
          />
          <Text style={[styles.bodyText, { color: c.secondary, marginTop: 8 }]}>
            {lastDone.date === today.date
              ? `${lastEffect.note} Recovery wirkt über Nacht — der Effekt erscheint morgen früh in HRV, Ruhepuls und Recover-Score.`
              : `${lastEffect.note} Dieser Effekt fließt bereits in deinen heutigen Recover-Score ein.`}
          </Text>
          {lastDone.feeling ? (
            <Text style={[styles.captionText, { color: c.tertiary, marginTop: 8 }]}>
              Dein Feedback danach: {lastDone.feeling}.
            </Text>
          ) : null}
        </FeatureSection>
      ) : null}

      <FeatureSection icon="bar-chart-2" title="Schlafphasen-Analyse" tag="DEMO" summary={arch.note} defaultOpen>
        <StackedBar
          segments={arch.stages.map((s) => ({
            label: s.label,
            value: s.minutes,
            shade: shades[s.key],
            sub: fmtH(s.minutes),
          }))}
        />
        <StatGrid
          items={[
            { label: "Gesamt", value: fmtH(arch.totalMin) },
            { label: `Tief (Ziel ${arch.deepTargetMin}m)`, value: `${arch.deepMin}m` },
            { label: `REM (Ziel ${arch.remTargetMin}m)`, value: `${arch.remMin}m` },
          ]}
        />
      </FeatureSection>

      <FeatureSection
        icon="git-branch"
        title="Schlaf-Ursachenanalyse"
        featureKey="recover_sleep_root_cause"
        summary={cause.hasIssue ? cause.topCause!.detail : "Keine wesentlichen Störfaktoren erkannt."}
      >
        {cause.hasIssue ? (
          <>
            <Callout emphasis text={`Wahrscheinlichste Ursache: ${cause.topCause!.label} (${cause.confidence} % der Faktoren).`} />
            <View style={{ gap: 12 }}>
              {cause.factors.map((f) => (
                <View key={f.id}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.factorLabel, { color: c.ink }]}>{f.label}</Text>
                    <Text style={[styles.factorPct, { color: c.tertiary }]}>{Math.round(f.severity * 100)}%</Text>
                  </View>
                  <RangeMeter value={f.severity * 100} invert />
                  <Text style={[styles.factorDetail, { color: c.secondary }]}>{f.detail}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Callout icon="check" text="Schlafqualität ohne erkennbare Störfaktoren — weiter so." />
        )}
      </FeatureSection>

      <FeatureSection icon="activity" title="HRV-Fingerabdruck" summary={hrv.note} featureKey="recover_hrv_fingerprint">
        <LockedFeatureCard featureKey="recover_hrv_fingerprint" minHeight={160}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6 }}>
            <Text style={[styles.captionText, { color: c.tertiary }]}>HRV (Herzratenvariabilität)</Text>
            <InfoIcon glossaryId="hrv" size={11} />
          </View>
          <MetricCorridor data={hrv.series} unit="ms" />
          <StatGrid
            items={[
              { label: "Heute", value: `${hrv.today} ms` },
              { label: "Baseline", value: `${hrv.baseline} ms` },
              { label: "Abweichung", value: `${hrv.deltaPct > 0 ? "+" : ""}${hrv.deltaPct}%` },
            ]}
          />
          <View style={{ flexDirection: "row" }}>
            <StatusPill label={`${hrv.band === "im" ? "im Normbereich" : hrv.band + " Baseline"}`} tone={hrv.band === "unter" ? "warn" : hrv.band === "über" ? "good" : "neutral"} />
          </View>
        </LockedFeatureCard>
      </FeatureSection>

      {/* MOVED from Plan: explains cross-pillar correlations — analysis, not planning */}
      <FeatureSection icon="link" title="Verbindungen zu anderen Pillars" summary="Schlaf hängt an Ernährung & Belastung.">
        <View style={{ gap: 10 }}>
          {links.map((l) => (
            <Pressable
              key={l.id}
              onPress={() => {
                tapFeedback();
                router.push(l.route as any);
              }}
              style={({ pressed }) => [styles.linkRow, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={{ flex: 1 }}>
                <View style={styles.rowStart}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{l.title}</Text>
                  <StatusPill label={l.pillar === "fuel" ? "Fuel" : "Move"} tone={l.tone} />
                </View>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{l.detail}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </Pressable>
          ))}
        </View>
      </FeatureSection>
      </>
      )}

      {plan && (
      <>
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(`/protocol/${recoProtoId}` as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Protokoll-Player</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>Recovery-Protokoll starten</Text>
        </View>
        <Feather name="play" size={18} color="#fff" />
      </Pressable>

      <FeatureSection
        icon="moon"
        title="Abend-Wind-Down"
        summary={`Routine ab ${wind.steps[0].time} Uhr bis Schlafenszeit ${wind.bedtime}.`}
        defaultOpen
      >
        <View style={{ gap: 12 }}>
          {wind.steps.map((s) => (
            <View key={s.offsetMin} style={styles.rowStart}>
              <Text style={[styles.windTime, { color: c.ink }]}>{s.time}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.zoneLabel, { color: c.ink }]}>{s.title}</Text>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{s.detail}</Text>
              </View>
            </View>
          ))}
        </View>
      </FeatureSection>

      <FeatureSection
        icon="bell"
        title="Smart-Alarm"
        summary={`Weckfenster ${wakeWindow.windowStart}–${wakeWindow.windowEnd} Uhr.`}
      >
        <StatGrid
          items={[
            { label: "Zielzeit Bett", value: wind.bedtime },
            { label: "Empfohlene Aufwachzeit", value: wakeWindow.recommendedWake },
            { label: "Weckfenster", value: `${wakeWindow.windowStart}–${wakeWindow.windowEnd}` },
            {
              label: "HRV-Trend",
              value:
                wakeWindow.hrvTrend === "rising"
                  ? "Steigend"
                  : wakeWindow.hrvTrend === "falling"
                    ? "Fallend"
                    : "Stabil",
            },
          ]}
        />
        <Callout icon="info" text={wakeWindow.note} />
      </FeatureSection>

      <FeatureSection icon="repeat" title="Schlafroutine" summary="Konsistente Zeiten stabilisieren den Rhythmus.">
        <Callout emphasis icon="target" text={wind.routineNote} />
      </FeatureSection>

      <FeatureSection icon="users" title="Recovery mit Begleitung" summary="Passende Recovery-Sessions & Partner in Connect.">
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/discover" as any);
          }}
          style={({ pressed }) => [styles.connectCta, { borderColor: c.borderStrong, opacity: pressed ? 0.7 : 1 }]}
        >
          <Feather name="compass" size={16} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, flex: 1 }}>
            Recovery-Partner in Connect finden
          </Text>
          <Feather name="arrow-right" size={16} color={c.tertiary} />
        </Pressable>
      </FeatureSection>

      <FeatureSection icon="clock" title="Koffein-Timing" summary={caf.note} defaultOpen>
        <StatGrid
          items={[
            { label: "Koffein-Stopp", value: `${caf.cutoff}` },
            { label: "Halbwertszeit", value: `${caf.halfLifeH} h` },
            { label: "Vor Schlaf", value: `${caf.hoursBefore} h` },
          ]}
        />
        <Callout icon="coffee" text={`Geplante Schlafenszeit ${caf.bedtime} Uhr — Koffein bis spätestens ${caf.cutoff} Uhr.`} />
      </FeatureSection>

      <FeatureSection icon="zap" title="Biohacking-Bibliothek" summary={`${hacks.length} Recovery-Protokolle, nach erwartetem HRV-Effekt sortiert.`}>
        <View style={{ gap: 12 }}>
          {hacks.map((h) => (
            <View key={h.id} style={[styles.protoRow, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <View style={styles.rowStart}>
                  <Text style={[styles.protoName, { color: c.ink }]}>{h.name}</Text>
                  {h.recommended ? <StatusPill label="Empfohlen" tone="good" /> : null}
                </View>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{h.detail}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={[styles.protoDelta, { color: c.ink }]}>+{h.expectedHrvDelta}</Text>
                <Text style={[styles.protoUnit, { color: c.tertiary }]}>ms HRV · {h.durationMin}m</Text>
              </View>
            </View>
          ))}
        </View>
      </FeatureSection>
      </>
      )}
    </>
  );
}

// ── SleepTracker ──────────────────────────────────────────────────────────────

const NAP_STEPS = [0, 15, 30, 45, 60, 90] as const;

function fmtSleepDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function sleepLogDuration(log: SleepLog): number {
  const bed = log.bedtimeHour * 60 + log.bedtimeMinute;
  const wake = log.wakeHour * 60 + log.wakeMinute;
  const nightMin = wake > bed ? wake - bed : 1440 - bed + wake;
  return nightMin + log.napMinutes;
}

function TimeField({
  label,
  hour,
  minute,
  onHour,
  onMinute,
}: {
  label: string;
  hour: number;
  minute: number;
  onHour: (h: number) => void;
  onMinute: (m: number) => void;
}) {
  const c = useColors();
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[styles.captionText, { color: c.tertiary }]}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Pressable
          onPress={() => { tapFeedback(); onHour((hour + 23) % 24); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${label} Stunde verringern`}
          style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, opacity: pressed ? 0.6 : 1 }]}
        >
          <Feather name="minus" size={13} color={c.secondary} />
        </Pressable>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 18, color: c.ink, minWidth: 26, textAlign: "center" }}>
          {pad(hour)}
        </Text>
        <Pressable
          onPress={() => { tapFeedback(); onHour((hour + 1) % 24); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${label} Stunde erhöhen`}
          style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, opacity: pressed ? 0.6 : 1 }]}
        >
          <Feather name="plus" size={13} color={c.secondary} />
        </Pressable>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 18, color: c.tertiary }}>:</Text>
        <Pressable
          onPress={() => { tapFeedback(); onMinute(minute === 0 ? 30 : 0); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${label} Minute wechseln`}
          style={({ pressed }) => [styles.stepBtn, { borderColor: c.border, paddingHorizontal: 8, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{pad(minute)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function SleepTracker({ today }: { today: import("@/lib/types").DayMetrics }) {
  const c = useColors();
  const { sleepLogs, logSleep, removeSleepLog } = useFoodLoop();

  const todayLog = sleepLogs?.find((s) => s.date === today.date);
  const [bedH, setBedH] = useState(todayLog?.bedtimeHour ?? 23);
  const [bedM, setBedM] = useState(todayLog?.bedtimeMinute ?? 0);
  const [wakeH, setWakeH] = useState(todayLog?.wakeHour ?? 7);
  const [wakeM, setWakeM] = useState(todayLog?.wakeMinute ?? 0);
  const [napMin, setNapMin] = useState(todayLog?.napMinutes ?? 0);

  const logId = todayLog?.id;
  useEffect(() => {
    if (todayLog) {
      setBedH(todayLog.bedtimeHour);
      setBedM(todayLog.bedtimeMinute);
      setWakeH(todayLog.wakeHour);
      setWakeM(todayLog.wakeMinute);
      setNapMin(todayLog.napMinutes);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logId]);

  const bed = bedH * 60 + bedM;
  const wake = wakeH * 60 + wakeM;
  const nightMin = wake > bed ? wake - bed : 1440 - bed + wake;
  const totalMin = nightMin + napMin;

  const handleSave = () => {
    tapFeedback();
    logSleep({ bedtimeHour: bedH, bedtimeMinute: bedM, wakeHour: wakeH, wakeMinute: wakeM, napMinutes: napMin });
  };

  const summary = todayLog
    ? `${fmtSleepDuration(sleepLogDuration(todayLog))} · eingetragen`
    : `${today.sleepDuration >= 60 ? fmtSleepDuration(today.sleepDuration) : "–"} · aus Demo`;

  return (
    <FeatureSection icon="moon" title="Schlaf eintragen" tag="MESSEN" summary={summary} defaultOpen>
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Trage Zubettgeh- und Aufwachzeit ein — sie fließen direkt in deinen Recover-Score. Kein Wearable nötig.
      </Text>

      {todayLog ? (
        <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken, marginBottom: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.loggedName, { color: c.ink }]}>
              {fmtSleepDuration(sleepLogDuration(todayLog))} Schlaf
            </Text>
            <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
              {String(todayLog.bedtimeHour).padStart(2, "0")}:{String(todayLog.bedtimeMinute).padStart(2, "0")} →{" "}
              {String(todayLog.wakeHour).padStart(2, "0")}:{String(todayLog.wakeMinute).padStart(2, "0")}
              {todayLog.napMinutes > 0 ? ` · Nickerchen +${todayLog.napMinutes} min` : ""}
            </Text>
          </View>
          <Pressable
            onPress={() => { tapFeedback(); removeSleepLog(todayLog.id); }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Schlaf-Eintrag entfernen"
          >
            <Feather name="x" size={17} color={c.tertiary} />
          </Pressable>
        </View>
      ) : null}

      <View style={{ gap: 14, marginTop: todayLog ? 4 : 8 }}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <TimeField label="Zubettgehen" hour={bedH} minute={bedM} onHour={setBedH} onMinute={setBedM} />
          <TimeField label="Aufwachen" hour={wakeH} minute={wakeM} onHour={setWakeH} onMinute={setWakeM} />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Feather name="clock" size={13} color={c.tertiary} />
          <Text style={[styles.captionText, { color: c.tertiary }]}>
            Schlafzeit: <Text style={{ color: c.secondary }}>{fmtSleepDuration(nightMin)}</Text>
          </Text>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.captionText, { color: c.tertiary }]}>Nickerchen</Text>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            {NAP_STEPS.map((n) => (
              <Pressable
                key={n}
                onPress={() => { tapFeedback(); setNapMin(n); }}
                accessibilityRole="button"
                accessibilityLabel={n === 0 ? "Kein Nickerchen" : `${n} Minuten Nickerchen`}
                style={({ pressed }) => ({
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: napMin === n ? c.ink : c.border,
                  backgroundColor: napMin === n ? c.ink : "transparent",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: napMin === n ? c.surface : c.secondary }}>
                  {n === 0 ? "Kein" : `+${n} min`}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={[styles.captionText, { color: c.tertiary, flex: 1 }]}>
            Gesamt: <Text style={{ color: c.secondary }}>{fmtSleepDuration(totalMin)}</Text>
          </Text>
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [styles.weightSaveBtn, { backgroundColor: c.ink, opacity: pressed ? 0.7 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Schlaf-Eintrag speichern"
          >
            <Text style={[styles.mealChipText, { color: c.surface }]}>Speichern</Text>
          </Pressable>
        </View>
      </View>
    </FeatureSection>
  );
}
