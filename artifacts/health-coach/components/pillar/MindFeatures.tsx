import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import {
  BulletList,
  Callout,
  CurveChart,
  FeatureSection,
  RangeMeter,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor } from "@/components/viz";
import { LockedFeatureCard } from "@/components/LockedFeatureCard";
import { ProgressBar, tapFeedback, withAlpha } from "@/components/ui";
import { InfoIcon } from "@/components/GlossarySheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  burnoutRisk,
  cognitiveForecast,
  dopamineState,
  interventionsMatcher,
  meditationRec,
  mentalNextAction,
  mentalTracking,
  moodCorrelation,
  buildResilienzProgram,
  suggestTodayProtocol,
  type MentalAction,
} from "@/lib/pillarEngines";
import { checkSafety, MEDICAL_RESPONSE, RED_FLAG_RESPONSE } from "@/lib/coach";
import { PROTOCOL_LIBRARY } from "@/lib/data/protocols";
import { protocolProvider } from "@/lib/providers";
import type { DayMetrics, ScoreResult } from "@/lib/types";
import { styles } from "./pillarStyles";

type PillarView = "plan" | "track" | "insights";

// ============================================================
// MIND features
// ============================================================
// Feature Assignment Notes — strict tab responsibility for the Mind pillar:
//
// Plan (future-oriented content only):
//   - MindNextActionCard — the next recommended mental action.
//   - Interventions-Matcher — ranked protocols to do next.
//   - Resilienz-Aufbauprogramm — 12-week program (start/continue).
//   - Atem-Player — breathing sessions to start.
//   - Fokus & Planung — deep-work / walk / NSDR tools to start.
//   - JournalPrompt — guided reflection to do now.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Überlastungs-Trend — MOVED from Messen: 14-day mental-load analysis.
//   - Kognitive Tagesprognose — MOVED from Messen: modelled focus curve.
//   - Burnout-Früherkennung — MOVED from Messen: risk-driver analysis.
//   - Stimmungs-Biomarker-Korrelation — MOVED from Messen: correlation analysis
//     (the duplicate "Stimmungs-Korrelation" summary card in Plan was removed —
//     the full analysis lives here).
//   - Dopamin-Balance — MOVED from Plan: state analysis from today's signals.
//
// Messen / Track (recording actions + today's check-in feedback only):
//   - Mentales Tracking — today's check-in values (stress/mood/focus/energy)
//     with a pointer to the daily check-in as the recording surface.
//
// Bibliothek & Verlauf: unchanged.
export function MindFeatures({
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
  const fc = cognitiveForecast(today, history);
  const burn = burnoutRisk(today, history);
  const med = meditationRec(today, recoverScore);
  const dop = dopamineState(today);
  const mt = mentalTracking(today, history);
  const next = mentalNextAction(today, history, recoverScore);
  const interventions = React.useMemo(
    () => interventionsMatcher(today, history, recoverScore, PROTOCOL_LIBRARY, 5),
    [today, history, recoverScore],
  );
  const moodCorr = React.useMemo(() => moodCorrelation(history), [history]);
  const { resilienzStartDate, startResilienzProgram, resetResilienzProgram } = useFoodLoop();
  const resilienz = React.useMemo(
    () => (resilienzStartDate ? buildResilienzProgram(resilienzStartDate, history) : null),
    [resilienzStartDate, history],
  );
  const track = view === "track";
  const plan = view === "plan";
  const insights = view === "insights";

  // Persönliches Learning in Alltagssprache: vergleicht deterministisch den
  // Folgetags-Stress nach Tagen mit vs. ohne Atemübung (nur bestehende Daten,
  // keine neue Metrik — reine Anzeige, fließt nirgends in den Score).
  const breathworkLearning = React.useMemo(() => {
    const withBreath: number[] = [];
    const withoutBreath: number[] = [];
    for (let i = 0; i < history.length - 1; i++) {
      const day = history[i]!;
      const nextStress = history[i + 1]!.stress;
      if (day.breathworkDone) withBreath.push(nextStress);
      else withoutBreath.push(nextStress);
    }
    if (withBreath.length < 3 || withoutBreath.length < 3) return null;
    const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
    const diff = avg(withoutBreath) - avg(withBreath);
    if (diff < 0.15) return null;
    return `Persönliches Learning: Nach Tagen mit Atemübung ist dein Stress am Folgetag im Schnitt ${diff
      .toFixed(1)
      .replace(".", ",")} Punkte niedriger — Atemarbeit wirkt bei dir spürbar nach.`;
  }, [history]);

  return (
    <>
      {/* ── TRACK (Check-in zuerst, dann alles Aktive) ── */}
      {track && (
      <>
      {/* Täglicher Check-in — der primäre Erfassungsweg für Mind, deshalb ganz oben. */}
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push("/checkin" as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Täglicher Check-in</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>Stress, Stimmung & Fokus erfassen</Text>
        </View>
        <Feather name="edit-3" size={18} color="#fff" />
      </Pressable>

      <FeatureSection
        icon="sliders"
        title="Mentales Tracking"
        summary={`Energie ${mt.energy}/100 · ${mt.energyLabel}`}
      >
        <StatGrid
          items={[
            { label: "Stress", value: `${mt.stress.toFixed(1)}/5` },
            { label: "Stimmung", value: `${mt.mood.toFixed(1)}/5` },
            { label: "Fokus", value: `${mt.focus.toFixed(1)}/5` },
            { label: "Energie", value: `${mt.energy}/100` },
          ]}
        />
        <View style={{ gap: 14, marginTop: 14 }}>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Stimmung · 14 Tage (1–5)</Text>
            <MetricCorridor data={history.slice(-14).map((d) => d.mood)} domain={[1, 5]} precision={1} height={92} />
          </View>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Stress · 14 Tage (1–5)</Text>
            <MetricCorridor data={history.slice(-14).map((d) => d.stress)} domain={[1, 5]} precision={1} height={92} />
          </View>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Fokus · 14 Tage (1–5)</Text>
            <MetricCorridor data={history.slice(-14).map((d) => d.focus)} domain={[1, 5]} precision={1} height={92} />
          </View>
        </View>
        <Callout
          icon="edit-3"
          text="Werte stammen aus deinem täglichen Check-in — aktualisiere sie dort, um den Score live zu bewegen."
        />
      </FeatureSection>
      </>
      )}

      {/* ── EINBLICKE (analytical content MOVED from Messen/Plan) ──
          Nur Muster, Korrelationen und persönliche Learnings — keine Start-Buttons. */}
      {insights && (
      <>
      {breathworkLearning ? (
        <Callout icon="zap" text={breathworkLearning} />
      ) : null}
      <FeatureSection icon="activity" title="Überlastungs-Trend" summary={mt.note}>
        <View style={styles.rowBetween}>
          <Text style={[styles.bigPct, { color: c.ink }]}>{mt.overloadToday}%</Text>
          <StatusPill
            label={`Trend ${mt.trend}`}
            tone={mt.trend === "sinkend" ? "good" : mt.trend === "steigend" ? "warn" : "neutral"}
          />
        </View>
        <MetricCorridor data={mt.overloadSeries} domain={[0, 100]} caption="Mentale Last · Korridor = Normalbereich" />
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 6 }]}>
          14-Tage mentale Last (höher = mehr Belastung)
        </Text>
      </FeatureSection>

      <FeatureSection icon="trending-up" title="Kognitive Tagesprognose" summary={fc.note} featureKey="mind_cognitive_forecast">
        <LockedFeatureCard featureKey="mind_cognitive_forecast" minHeight={120}>
          <CurveChart points={fc.hours} peakHour={fc.peakHour} dipHour={fc.dipHour} />
          <StatGrid
            items={[
              { label: "Peak (Deep Work)", value: fc.peakWindow },
              { label: "Tief (Routine)", value: fc.dipWindow },
            ]}
          />
        </LockedFeatureCard>
      </FeatureSection>

      <FeatureSection icon="alert-octagon" title="Burnout-Früherkennung" summary={burn.note} featureKey="mind_burnout_risk">
        <LockedFeatureCard featureKey="mind_burnout_risk" minHeight={120}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 }}>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Burnout-Risiko</Text>
            <InfoIcon glossaryId="burnout_risk" size={11} />
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{burn.pct}%</Text>
            <StatusPill label={burn.level} tone={burn.level === "niedrig" ? "good" : "warn"} />
          </View>
          <RangeMeter value={burn.pct} invert />
          {burn.drivers.length ? <BulletList items={burn.drivers} /> : null}
        </LockedFeatureCard>
      </FeatureSection>

      {/* Mood-Biomarker-Korrelation — Einblicke */}
      <FeatureSection
        icon="bar-chart-2"
        title="Stimmungs-Biomarker-Korrelation"
        summary={moodCorr.status === "ok" ? moodCorr.summary : `Noch ${moodCorr.minDaysRequired - moodCorr.daysAnalyzed} Tage bis zur Auswertung`}
        featureKey="mind_mood_correlation"
      >
        <LockedFeatureCard featureKey="mind_mood_correlation" minHeight={120}>
          {moodCorr.status === "insufficient" ? (
            <>
              <Callout
                icon="info"
                text={`${moodCorr.daysAnalyzed}/${moodCorr.minDaysRequired} Tage Check-in-Daten vorhanden. Führe täglich deinen Check-in durch — ab ${moodCorr.minDaysRequired} Tagen erkennt FoodLoop automatisch, welche Biomarker deine Stimmung am stärksten beeinflussen.`}
              />
              <ProgressBar
                value={Math.round((moodCorr.daysAnalyzed / moodCorr.minDaysRequired) * 100)}
                color={c.ink}
              />
            </>
          ) : (
            <>
              <Text style={[styles.captionText, { color: c.secondary, marginBottom: 10 }]}>{moodCorr.summary}</Text>
              {moodCorr.factors.slice(0, 4).map((f) => (
                <View key={f.key} style={[styles.correlRow, { borderBottomColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.correlLabel, { color: c.ink }]}>{f.label}</Text>
                    <Text style={[styles.correlInsight, { color: c.secondary }]} numberOfLines={2}>{f.insight}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Text style={[styles.correlR, { color: c.ink }]}>
                      {f.direction === "positive" ? "↑" : "↓"} {(f.strength * 100).toFixed(0)}%
                    </Text>
                    <StatusPill
                      label={f.confidence}
                      tone={f.confidence === "hoch" ? "good" : f.confidence === "mittel" ? "neutral" : "neutral"}
                    />
                  </View>
                </View>
              ))}
              {moodCorr.factors.length === 0 && (
                <Callout icon="info" text={`${moodCorr.daysAnalyzed} Tage analysiert — noch kein eindeutiger Zusammenhang. Mehr Daten erhöhen die Aussagekraft.`} />
              )}
            </>
          )}
        </LockedFeatureCard>
      </FeatureSection>

      {/* MOVED from Plan: dopamine state analysis from today's signals */}
      <FeatureSection icon="battery" title="Dopamin-Balance" summary={`Zustand: ${dop.level}`} featureKey="mind_dopamine_state">
        <LockedFeatureCard featureKey="mind_dopamine_state" minHeight={140}>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{dop.pct}</Text>
            <StatusPill label={dop.level} tone={dop.level === "ausgeglichen" ? "good" : "warn"} />
          </View>
          <RangeMeter value={dop.pct} />
          <BulletList items={dop.signals} />
          <Text style={[styles.captionText, { color: c.secondary, marginTop: 4 }]}>Protokoll:</Text>
          <BulletList items={dop.protocol} ordered />
        </LockedFeatureCard>
      </FeatureSection>
      </>
      )}

      {/* ── PLAN ── */}
      {plan && (
      <>
      <MindNextActionCard action={next} />

      {/* Interventions-Matcher */}
      <FeatureSection
        icon="list"
        title="Interventions-Matcher"
        summary={`Top-Match: ${interventions[0]?.protocol.title ?? "—"}`}
      >
        {interventions.map((m, i) => (
          <InterventionRow key={m.protocol.id} match={m} isFirst={i === 0} />
        ))}
        <Callout
          icon="info"
          text="Ranking basiert auf deinem heutigen Stress, Stimmung, Fokus und Erholungsstand — aktualisiert sich täglich."
        />
      </FeatureSection>

      {/* Resilienz-Aufbauprogramm */}
      <FeatureSection
        icon="shield"
        title="Resilienz-Aufbauprogramm"
        summary={resilienz ? `Woche ${resilienz.currentWeek} · ${resilienz.phaseLabel}` : "12-Wochen Hormese-Programm"}
        featureKey="mind_resilience_program"
      >
        <LockedFeatureCard featureKey="mind_resilience_program" minHeight={140}>
          {resilienz ? (
            <ResilienzProgramCard program={resilienz} onReset={resetResilienzProgram} />
          ) : (
            <ResilienzStartCard onStart={startResilienzProgram} />
          )}
        </LockedFeatureCard>
      </FeatureSection>

      {/* "Stimmungs-Korrelation" summary REMOVED from Plan — the full
          Stimmungs-Biomarker-Korrelation analysis lives in Einblicke. */}

      <FeatureSection
        icon="wind"
        title="Atem-Player"
        summary="Geführte Atemübungen mit Live-Animation."
      >
        <ToolRow
          icon="square"
          title="Box Breathing"
          detail="4 · 4 · 4 · 4 — beruhigt und fokussiert."
          onPress={() => {
            tapFeedback();
            router.push("/breathwork?pattern=box");
          }}
        />
        <ToolRow
          icon="moon"
          title="4-7-8 Atmung"
          detail="Lange Ausatmung — ideal zum Herunterfahren."
          onPress={() => {
            tapFeedback();
            router.push("/breathwork?pattern=478");
          }}
        />
      </FeatureSection>

      <FeatureSection icon="target" title="Fokus & Planung" summary="Deep-Work, Bewegung und mentale Resets.">
        <ToolRow
          icon="clock"
          title="Fokus-Timer"
          detail="Ablenkungsfreier Deep-Work-Block."
          onPress={() => {
            tapFeedback();
            router.push("/focus");
          }}
        />
        <ToolRow
          icon="navigation"
          title="Walk & Talk"
          detail="Bewegtes Denken — Klarheit und Stimmung."
          onPress={() => {
            tapFeedback();
            router.push("/focus?mode=walk");
          }}
        />
        <ToolRow
          icon="moon"
          title="NSDR-Mentalreset"
          detail="Nicht-Schlaf-Tiefenruhe, 4-7-8 geführt."
          onPress={() => {
            tapFeedback();
            router.push("/breathwork?pattern=478");
          }}
        />
      </FeatureSection>

      <JournalPrompt today={today} />
      </>
      )}
    </>
  );
}

// ---------- Mind plan helpers ----------

function InterventionRow({ match, isFirst }: { match: import("@/lib/pillarEngines").InterventionMatch; isFirst: boolean }) {
  const c = useColors();
  const proto = match.protocol;
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        router.push(`/protocol/${proto.id}` as any);
      }}
      style={({ pressed }) => [
        styles.interventionRow,
        { borderColor: isFirst ? c.ink : c.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={styles.interventionRank}>
        <Text style={[styles.interventionRankText, { color: isFirst ? c.surface : c.secondary }]}>
          {match.rank}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={[styles.interventionTitle, { color: c.ink }]}>{proto.title}</Text>
          {isFirst && (
            <View style={[styles.topMatchBadge, { backgroundColor: c.ink }]}>
              <Text style={[styles.topMatchText, { color: c.surface }]}>TOP</Text>
            </View>
          )}
        </View>
        <Text style={[styles.interventionReason, { color: c.secondary }]} numberOfLines={2}>
          {match.reason}
        </Text>
        <Text style={[styles.interventionMeta, { color: c.tertiary }]}>
          {proto.durationMin} Min · {proto.goalTags.slice(0, 2).join(", ")}
        </Text>
      </View>
      <Feather name="play-circle" size={20} color={isFirst ? c.ink : c.tertiary} />
    </Pressable>
  );
}

function ResilienzStartCard({ onStart }: { onStart: () => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 14 }}>
      <Text style={[styles.miniHeadline, { color: c.ink }]}>12 Wochen Resilienz-Aufbau</Text>
      <Text style={[styles.miniBody, { color: c.secondary }]}>
        Progressives Hormese-Programm: wöchentlich steigende Kälte-, Wärme- und Atemreize trainieren dein Nervensystem für echte Stresstoleranz — messbar über deine HRV-Adaptation.
      </Text>
      <BulletList
        items={[
          "Phase 1 (Wo 1–3): Grundlage — sanfte Kältereize + Box-Breathing",
          "Phase 2 (Wo 4–6): Adaptation — Dosierung steigern, Wim-Hof einführen",
          "Phase 3 (Wo 7–9): Intensivierung — Sauna, Kaltbad, maximale Atemarbeit",
          "Phase 4 (Wo 10–12): Integration — Routine festigen, Adaptation messen",
        ]}
      />
      <Pressable
        onPress={() => { tapFeedback(); onStart(); }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>12 Wochen · täglich ~10 Min</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>Programm starten</Text>
        </View>
        <Feather name="arrow-right" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

function ResilienzProgramCard({
  program,
  onReset,
}: {
  program: import("@/lib/pillarEngines").ResilienzProgramState;
  onReset: () => void;
}) {
  const c = useColors();
  const { weekAssignment: wa, adaptation: ad } = program;
  return (
    <View style={{ gap: 14 }}>
      {/* Progress header */}
      <View style={styles.rowBetween}>
        <View>
          <Text style={[styles.miniLabel, { color: c.tertiary }]}>
            Phase {Math.ceil(program.currentWeek / 3)} · {program.phaseLabel}
          </Text>
          <Text style={[styles.miniHeadline, { color: c.ink }]}>
            Woche {program.currentWeek} / 12
          </Text>
        </View>
        <StatusPill
          label={program.programComplete ? "Abgeschlossen" : `${program.progressPct}%`}
          tone={program.programComplete ? "good" : "neutral"}
        />
      </View>
      <ProgressBar value={program.progressPct} color={c.ink} />

      {/* Week assignment */}
      <View style={[styles.resilienzBlock, { backgroundColor: c.surfaceSunken }]}>
        <Text style={[styles.miniLabel, { color: c.tertiary }]}>Wochenaufgabe</Text>
        <StatGrid
          items={[
            { label: "Stressor", value: `${wa.stressor} · ${wa.stressorDuration}` },
            { label: "Atemarbeit", value: wa.breathwork },
            { label: "Mental", value: wa.mindPractice },
          ]}
        />
        <Text style={[styles.captionText, { color: c.secondary, marginTop: 6 }]}>Ziel: {wa.goal}</Text>
      </View>

      {/* HRV Adaptation */}
      <View>
        <Text style={[styles.miniLabel, { color: c.tertiary, marginBottom: 6 }]}>HRV-Adaptation</Text>
        <StatGrid
          items={[
            { label: "Baseline", value: `${ad.hrvBaseline} ms` },
            { label: "Aktuell", value: `${ad.hrvNow} ms` },
            { label: "Delta", value: `${ad.delta >= 0 ? "+" : ""}${ad.delta} ms` },
            { label: "Trend", value: ad.trend },
          ]}
        />
        {ad.weeklySeries.length >= 2 && (
          <View style={{ marginTop: 8 }}>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Wöchentliche HRV-Kurve</Text>
            <MetricCorridor
              data={ad.weeklySeries}
              domain={[Math.min(...ad.weeklySeries) - 5, Math.max(...ad.weeklySeries) + 5]}
              height={70}
            />
          </View>
        )}
      </View>

      {/* Milestone */}
      {program.nextMilestone ? (
        <Callout icon="flag" text={program.nextMilestone} />
      ) : null}

      {/* Protocol deep-link */}
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(`/protocol/${wa.protocolId}` as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Heute starten</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>{wa.stressor} · {wa.stressorDuration}</Text>
        </View>
        <Feather name="play-circle" size={18} color="#fff" />
      </Pressable>

      <Pressable
        onPress={() => { tapFeedback(); onReset(); }}
        style={{ alignSelf: "center", padding: 4 }}
      >
        <Text style={[styles.captionText, { color: c.tertiary }]}>Programm zurücksetzen</Text>
      </Pressable>
    </View>
  );
}

function MindNextActionCard({ action }: { action: MentalAction }) {
  const c = useColors();
  return (
    <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <Text style={[styles.miniLabel, { color: c.tertiary }]}>Mental-Performance · nächste Aktion</Text>
      <Text style={[styles.miniHeadline, { color: c.ink }]}>{action.title}</Text>
      <Text style={[styles.miniBody, { color: c.secondary }]}>{action.reason}</Text>
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(action.href as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1, marginTop: 14 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>{action.durationMin} Min</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>{action.ctaLabel}</Text>
        </View>
        <Feather name="arrow-right" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

function ToolRow({
  icon,
  title,
  detail,
  onPress,
  disabled,
}: {
  icon: any;
  title: string;
  detail: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.toolRow, { borderColor: c.border, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[styles.toolIcon, { backgroundColor: c.surfaceSunken }]}>
        <Feather name={icon} size={16} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.toolTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[styles.toolDetail, { color: c.secondary }]}>{detail}</Text>
      </View>
      {disabled ? (
        <View style={[styles.soonTag, { borderColor: c.borderStrong }]}>
          <Text style={[styles.soonText, { color: c.tertiary }]}>BALD</Text>
        </View>
      ) : (
        <Feather name="arrow-right" size={18} color={c.tertiary} />
      )}
    </Pressable>
  );
}

function JournalPrompt({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { completeProtocol } = useFoodLoop();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<null | { type: "ok" | "safety"; msg: string }>(null);

  const prompt =
    today.mood <= 2.5
      ? "Was hat dich heute belastet — und was war ein kleiner Lichtblick?"
      : today.stress >= 3.5
        ? "Was kostet dich gerade Energie, das du heute loslassen kannst?"
        : "Wofür bist du heute dankbar, und was ist dein nächster kleiner Schritt?";

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    tapFeedback();
    const safety = checkSafety(t);
    if (safety === "red") {
      setStatus({ type: "safety", msg: RED_FLAG_RESPONSE });
      return;
    }
    if (safety === "medical") {
      setStatus({ type: "safety", msg: MEDICAL_RESPONSE });
      return;
    }
    completeProtocol({
      protocolId: "pr-journaling",
      pillar: "mind",
      title: "Reflexions-Journal",
      effect: {},
    });
    setStatus({ type: "ok", msg: "Gespeichert — notiert in deinem Verlauf." });
    setText("");
  };

  return (
    <FeatureSection icon="edit-3" title="Journaling" summary="Kurze geführte Reflexion mit Sicherheits-Check.">
      <Callout icon="help-circle" text={prompt} />
      <TextInput
        value={text}
        onChangeText={(v) => {
          setText(v);
          if (status) setStatus(null);
        }}
        placeholder="Schreib ein paar Zeilen…"
        placeholderTextColor={c.tertiary}
        multiline
        style={[styles.journalInput, { color: c.ink, borderColor: c.border, backgroundColor: c.surfaceSunken }]}
      />
      {status ? (
        <View
          style={[
            styles.journalNote,
            {
              borderColor: status.type === "safety" ? c.borderStrong : c.border,
              backgroundColor: c.surfaceSunken,
            },
          ]}
        >
          <Feather name={status.type === "safety" ? "alert-triangle" : "check"} size={15} color={c.ink} />
          <Text style={[styles.journalNoteText, { color: c.secondary }]}>{status.msg}</Text>
        </View>
      ) : null}
      <Pressable onPress={submit} style={[styles.journalBtn, { backgroundColor: c.ink }]}>
        <Text style={[styles.journalBtnText, { color: c.primaryForeground }]}>Eintrag speichern</Text>
      </Pressable>
    </FeatureSection>
  );
}
