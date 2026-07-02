import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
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
//   - Recover has no manual recording actions in this component; the parent tab
//     keeps the measured Metriken list.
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

  return (
    <>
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
