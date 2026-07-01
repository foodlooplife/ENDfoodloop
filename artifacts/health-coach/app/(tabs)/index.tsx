import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { tapFeedback } from "@/components/ui";
import { CoachMark } from "@/components/CoachMark";
import { WatchCheckinBanner } from "@/components/WatchCheckinBanner";
import { InfoIcon } from "@/components/GlossarySheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { getGlossaryEntry } from "@/lib/glossary";
import { useColors } from "@/hooks/useColors";
import { useServerScore } from "@/hooks/useServerScore";
import { buildDailyOperatingPlan } from "@/lib/dailyPlan";
import { coachRole as resolveCoachRole, COACH_ROLE_ORDER, COACH_ROLES } from "@/lib/coach";
import { rehabDailyRecommendation, latestEntry as rehabLatestEntry, shouldShowRehabCard } from "@/lib/rehabEngine";
import {
  computeDigitalTwinStatus,
  computeWhatChanged,
} from "@/lib/digitalTwin";
import { PILLAR_META } from "@/lib/scoreEngine";
import { serverScoreToScoreResult } from "@/lib/serverScoreAdapter";
import { PillarKey } from "@/lib/types";
import { toWeatherContext } from "@/lib/weatherUtils";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function greetingLabel(name: string): string {
  const h = new Date().getHours();
  const first = name.split(" ")[0];
  if (h < 11) return `Guten Morgen, ${first}`;
  if (h < 17) return `Guten Tag, ${first}`;
  return `Guten Abend, ${first}`;
}

function initialsFrom(displayName: string) {
  return displayName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

function eyebrowLabel() {
  return new Date()
    .toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
}

interface QuickAction {
  id: string;
  icon: keyof typeof Feather.glyphMap;
  label: string;
  route: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  { id: "coach", icon: "message-circle", label: "Coach", route: "/(tabs)/coach?intent=ask" },
  { id: "food", icon: "coffee", label: "Essen", route: "/pillar/fuel?tab=track" },
  { id: "run", icon: "activity", label: "Lauf", route: "/move/run" },
  { id: "checkin", icon: "sun", label: "Check-in", route: "/checkin" },
];

// ─────────────────────────────────────────────────────────────────────────────
// MiniRecap — shown exactly once after onboarding completes at first score
// Sources title/body from the central glossary (recap:first_score entry).
// ─────────────────────────────────────────────────────────────────────────────
function MiniRecap() {
  const c = useColors();
  const { seenGuidance, markGuidanceSeen, onboarded } = useFoodLoop();
  const RECAP_ID = "recap:first_score";
  const seen = seenGuidance.includes(RECAP_ID);
  // Only show after onboarding is fully complete and not yet dismissed
  if (!onboarded || seen) return null;
  const entry = getGlossaryEntry(RECAP_ID);
  if (!entry) return null;
  return (
    <View
      style={{
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        backgroundColor: c.ink,
        padding: 16,
        gap: 6,
        marginBottom: 12,
      }}
    >
      <Text
        style={{
          fontFamily: "Inter_700Bold",
          fontSize: 13,
          color: c.background,
          letterSpacing: 0.2,
        }}
      >
        {entry.title}
      </Text>
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 13,
          color: "rgba(255,255,255,0.72)",
          lineHeight: 19,
        }}
      >
        {entry.body}
      </Text>
      <Pressable
        onPress={() => markGuidanceSeen(RECAP_ID)}
        style={({ pressed }) => ({
          alignSelf: "flex-start",
          marginTop: 4,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 12,
            color: "rgba(255,255,255,0.55)",
            letterSpacing: 0.3,
          }}
        >
          Verstanden ✕
        </Text>
      </Pressable>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Screen
// ─────────────────────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useColors();

  const {
    today,
    history,
    score: localScore,
    profile,
    healthProfile,
    weather: weatherState,
    coachRole: coachRoleId,
    setCoachRole,
    rehabCase,
    rehabEntries,
    addRehabEntry,
    checkin,
  } = useFoodLoop();

  // The Mind Check-in is "done" only when an entry exists for today's date.
  const checkinToday = !!checkin && checkin.date === today.date;

  const serverScoreRaw = useServerScore();
  const score = useMemo(
    () =>
      serverScoreRaw &&
      typeof serverScoreRaw === "object" &&
      "total" in serverScoreRaw &&
      (serverScoreRaw as any).total > 0
        ? serverScoreToScoreResult(serverScoreRaw as Parameters<typeof serverScoreToScoreResult>[0])
        : localScore,
    [serverScoreRaw, localScore],
  );

  const weatherCtx = useMemo(
    () => (weatherState.status === "ready" ? toWeatherContext(weatherState.data) : undefined),
    [weatherState.status, weatherState.data],
  );

  const plan = useMemo(
    () =>
      buildDailyOperatingPlan(
        today,
        history,
        score,
        profile.primaryGoal ?? "balanced",
        weatherCtx,
        [],
      ),
    [today, history, score, profile.primaryGoal, weatherCtx],
  );

  const limitingPillar = plan.limitingPillar;
  const displayName = profile.displayName ?? "Anna";

  const pillarScores = useMemo<Record<PillarKey, number>>(
    () => ({
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    }),
    [score.pillars],
  );

  const twinStatus = useMemo(
    () => computeDigitalTwinStatus(score, today, history),
    [score, today, history],
  );

  const whatChanged = useMemo(() => computeWhatChanged(history)[0] ?? null, [history]);

  const bestAction = useMemo(() => {
    const rows = plan.pillarRows;
    if (!rows.length) return null;
    return rows.find((r) => r.pillar === limitingPillar) ?? rows[0];
  }, [plan.pillarRows, limitingPillar]);

  const activeRole = useMemo(() => resolveCoachRole(coachRoleId ?? "balanced"), [coachRoleId]);

  const [rolePickerOpen, setRolePickerOpen] = useState(false);

  const rehabSnap = useMemo(() => {
    if (!rehabCase?.active) return null;
    const entry = rehabLatestEntry(rehabEntries, score.date);
    return rehabDailyRecommendation({
      caseType: rehabCase.type,
      entry,
      recoverScore: score.pillars.recover.score,
    });
  }, [rehabCase, rehabEntries, score.date, score.pillars.recover.score]);

  const navigate = useCallback(
    (route: string) => {
      router.push(route as any);
    },
    [router],
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 100,
          paddingHorizontal: 20,
        }}
      >
        {/* ── Header ── */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <LogoMark size={26} color={c.ink} />
            <Text style={[s.eyebrow, { color: c.tertiary }]}>{eyebrowLabel()}</Text>
          </View>
          <View style={s.headerRight}>
            <Pressable
              onPress={() => navigate("/(tabs)/coach?intent=ask")}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="AI Coach öffnen"
              style={({ pressed }) => [
                s.iconBtn,
                { borderColor: c.border, backgroundColor: c.surface },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Feather name="message-circle" size={17} color={c.ink} />
            </Pressable>
            <Pressable
              onPress={() => navigate("/(tabs)/profile")}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="Profil öffnen"
            >
              <ProfileAvatar
                imageUri={healthProfile?.imageUri}
                initials={initialsFrom(displayName)}
                size={36}
              />
            </Pressable>
          </View>
        </View>

        {/* ── Greeting (compact, single line) ── */}
        <Text style={[s.greeting, { color: c.ink }]}>{greetingLabel(displayName)}</Text>

        {/* ── Coach Mark (shown only on first visit) ── */}
        <CoachMark guidanceId="tour:home" />

        {/* ── Biological Score (compact summary card) ── */}
        <Pressable
          onPress={() => navigate("/score-detail")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.card,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={s.scoreTopRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>BIOLOGISCHER SCORE</Text>
                <InfoIcon glossaryId="biological_score" size={11} />
              </View>
              <View style={s.scoreNumRow}>
                <Text style={[s.scoreNum, { color: c.ink }]}>{Math.round(score.total)}</Text>
                <Text style={[s.scoreMax, { color: c.tertiary }]}>/100</Text>
              </View>
              <Text style={[s.scoreStatus, { color: c.secondary }]}>{twinStatus.label}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.tertiary} />
          </View>
          <View style={s.scorePillarsRow}>
            {(["recover", "move", "fuel", "mind"] as PillarKey[]).map((pk) => (
              <Pressable
                key={pk}
                onPress={() => navigate(`/pillar/${pk}`)}
                onPressIn={tapFeedback}
                style={s.scorePillarCol}
              >
                <View style={[s.scorePillarTrack, { backgroundColor: c.surfaceSunken }]}>
                  <View
                    style={[
                      s.scorePillarFill,
                      {
                        backgroundColor: pk === limitingPillar ? c.ink : c.secondary,
                        width: `${Math.max(4, Math.min(100, pillarScores[pk]))}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={[s.scorePillarLabel, { color: c.tertiary }]}>
                  {PILLAR_META[pk].label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>

        {/* ── Apple-Watch-Check-in-Bestätigung (kurz, selbst ausblendend) ── */}
        <WatchCheckinBanner />

        {/* ── Mini-Recap (shown once after first score is computed) ── */}
        <MiniRecap />

        {/* ── Nächste Aktion: Mind Check-in (only until today's check-in is done) ── */}
        {!checkinToday ? (
          <Pressable
            onPress={() => navigate("/checkin")}
            onPressIn={tapFeedback}
            accessibilityRole="button"
            accessibilityLabel="Mind Check-In ausfüllen"
            style={({ pressed }) => [
              s.card,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[s.cardEyebrow, { color: c.tertiary }]}>NÄCHSTE AKTION</Text>
            <View style={s.actionRow}>
              <View style={[s.actionIconWrap, { backgroundColor: c.surfaceSunken }]}>
                <Feather name="moon" size={18} color={c.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.actionLabel, { color: c.ink }]}>Mind Check-In ausfüllen</Text>
                <Text style={[s.actionReason, { color: c.tertiary }]} numberOfLines={2}>
                  Dein heutiger Mind Check-in fehlt noch — dauert unter 30 Sekunden.
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </View>
          </Pressable>
        ) : null}

        {/* ── Beste Aktion heute (most actionable — first) ── */}
        {bestAction ? (
          <Pressable
            onPress={() => navigate(bestAction.route)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.card,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[s.cardEyebrow, { color: c.tertiary }]}>BESTE AKTION HEUTE</Text>
            <View style={s.actionRow}>
              <View style={[s.actionIconWrap, { backgroundColor: c.surfaceSunken }]}>
                <Feather
                  name={PILLAR_META[(bestAction.pillar ?? "recover") as PillarKey].icon as any}
                  size={18}
                  color={c.ink}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.actionLabel, { color: c.ink }]}>{bestAction.label}</Text>
                <Text style={[s.actionReason, { color: c.tertiary }]} numberOfLines={2}>
                  {bestAction.reason}
                </Text>
              </View>
              <Feather name="arrow-right" size={18} color={c.tertiary} />
            </View>
          </Pressable>
        ) : null}

        {/* ── Was hat sich geändert ── */}
        <Pressable
          onPress={() => navigate("/twin")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.card,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={s.cardHeader}>
            <Text style={[s.cardEyebrow, { color: c.tertiary }]}>WAS HAT SICH GEÄNDERT</Text>
            {whatChanged ? (
              <View style={[s.confChip, { backgroundColor: c.surfaceSunken }]}>
                <Text style={[s.confChipText, { color: c.secondary }]}>
                  Konfidenz {whatChanged.confidence}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[s.cardBody, { color: c.ink }]}>
            {whatChanged
              ? whatChanged.headline
              : "Heute keine auffälligen Veränderungen — schöne Konstanz. Bleib bei deiner Routine."}
          </Text>
        </Pressable>

        {/* ── Quick Actions ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.quickRow}
          style={{ marginHorizontal: -20, marginBottom: 6 }}
        >
          {QUICK_ACTIONS.map((qa) => (
            <Pressable
              key={qa.id}
              onPress={() => navigate(qa.route)}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel={qa.label}
              style={({ pressed }) => [s.quickItem, pressed && { opacity: 0.7 }]}
            >
              <View style={[s.quickCircle, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Feather name={qa.icon} size={20} color={c.ink} />
              </View>
              <Text style={[s.quickLabel, { color: c.secondary }]}>{qa.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* ── Rehab Coach card — only when a case is active and persisted ── */}
        {shouldShowRehabCard(rehabCase, rehabSnap) ? (
          <View style={[s.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            {/* Tap to navigate to full rehab screen */}
            <Pressable
              onPress={() => navigate("/rehab" as any)}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="Reha-Übersicht öffnen"
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Feather name="shield" size={14} color={c.secondary} />
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>REHA-COACH</Text>
                <View style={{ flex: 1 }} />
                <Feather name="chevron-right" size={13} color={c.tertiary} />
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15.5, color: c.ink, letterSpacing: -0.2 }}>
                {rehabSnap!.headline}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 5, lineHeight: 19 }} numberOfLines={2}>
                {rehabSnap!.rationale}
              </Text>
            </Pressable>

            {/* Inline quick-log row */}
            <RehabQuickLogRow
              todayISO={today.date}
              rehabEntries={rehabEntries}
              onLog={addRehabEntry}
              c={c}
              onNavigateDetail={() => navigate("/rehab-entry" as any)}
            />
          </View>
        ) : null}

        {/* ── Coach Card ── */}
        <Pressable
          onPress={() => navigate("/(tabs)/coach")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.coachCard,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.9 },
          ]}
        >
          <View style={s.coachAvatar}>
            <Feather name="message-circle" size={18} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2, flexWrap: "wrap" }}>
              <Text style={s.coachTitle}>AI Coach</Text>
              <Pressable
                onPress={(e) => { e.stopPropagation(); tapFeedback(); setRolePickerOpen(true); }}
                accessibilityRole="button"
                accessibilityLabel={`Aktiver Modus: ${activeRole.label}. Tippen zum Wechseln.`}
                style={({ pressed }) => [s.roleBadge, pressed && { opacity: 0.7 }]}
              >
                <Feather name={activeRole.icon as React.ComponentProps<typeof Feather>["name"]} size={10} color="rgba(255,255,255,0.7)" />
                <Text style={s.roleBadgeTxt}>{activeRole.label}</Text>
                <Feather name="chevron-down" size={9} color="rgba(255,255,255,0.5)" />
              </Pressable>
            </View>
            <Text style={s.coachSub} numberOfLines={2}>
              {limitingPillar
                ? `Warum limitiert ${PILLAR_META[limitingPillar].label} meinen Score heute?`
                : "Was soll ich heute als Erstes tun?"}
            </Text>
          </View>
          <Feather name="arrow-right" size={16} color="rgba(255,255,255,0.7)" />
        </Pressable>
      </ScrollView>

      {/* ── Coach Mode Picker Modal ── */}
      <Modal
        visible={rolePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRolePickerOpen(false)}
      >
        <Pressable style={s.pickerOverlay} onPress={() => setRolePickerOpen(false)}>
          <Pressable style={[s.pickerSheet, { backgroundColor: c.surface }]} onPress={() => {}}>
            <View style={[s.pickerHandle, { backgroundColor: c.border }]} />
            <Text style={[s.pickerTitle, { color: c.ink }]}>Coach-Modus wählen</Text>
            <Text style={[s.pickerSub, { color: c.secondary }]}>
              Der Modus beeinflusst, worauf dein Coach seinen Fokus legt.
            </Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
              {COACH_ROLE_ORDER.map((id) => {
                const r = COACH_ROLES[id];
                const active = id === (coachRoleId ?? "balanced");
                return (
                  <Pressable
                    key={id}
                    onPress={() => {
                      tapFeedback();
                      setCoachRole(id);
                      setRolePickerOpen(false);
                    }}
                    style={({ pressed }) => [
                      s.pickerRow,
                      { borderColor: c.border },
                      active && { backgroundColor: c.surfaceSunken },
                      pressed && { opacity: 0.75 },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                  >
                    <View style={[s.pickerIconWrap, { backgroundColor: active ? c.ink : c.surfaceSunken }]}>
                      <Feather name={r.icon as React.ComponentProps<typeof Feather>["name"]} size={15} color={active ? "#fff" : c.secondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.pickerRowLabel, { color: c.ink }]}>{r.label}</Text>
                      <Text style={[s.pickerRowSub, { color: c.secondary }]} numberOfLines={1}>{r.short}</Text>
                    </View>
                    {active ? <Feather name="check" size={15} color={c.ink} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ─── Rehab quick-log components (inline in Today card) ────────────────────────

type RehabLogEntry = { pain: number; swelling: number; mobility: number; symmetry: number; reps: number };

function StepperCell({
  label,
  value,
  min,
  max,
  step,
  onChange,
  c,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: c.surfaceSunken, borderRadius: 10, padding: 8, alignItems: "center" }}>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary, letterSpacing: 0.3, textTransform: "uppercase" }}>
        {label}
      </Text>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, marginVertical: 4, fontVariant: ["tabular-nums"] as any }}>
        {value}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Pressable
          onPress={() => onChange(Math.max(min, value - step))}
          accessibilityRole="button"
          accessibilityLabel={`${label} verringern`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Feather name="minus" size={16} color={c.secondary} />
        </Pressable>
        <Pressable
          onPress={() => onChange(Math.min(max, value + step))}
          accessibilityRole="button"
          accessibilityLabel={`${label} erhöhen`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Feather name="plus" size={16} color={c.secondary} />
        </Pressable>
      </View>
    </View>
  );
}

function RehabQuickLogRow({
  todayISO,
  rehabEntries,
  onLog,
  c,
  onNavigateDetail,
}: {
  todayISO: string;
  rehabEntries: Array<{ id: string; date: string; pain: number; mobility: number; symmetry: number; reps?: number }>;
  onLog: (e: RehabLogEntry) => void;
  c: ReturnType<typeof useColors>;
  onNavigateDetail: () => void;
}) {
  const todayEntry = rehabEntries.find((e) => e.date === todayISO) ?? null;
  const [pain, setPain] = useState(() => todayEntry?.pain ?? 3);
  const [mobility, setMobility] = useState(() => todayEntry?.mobility ?? 70);
  const [reps, setReps] = useState(() => todayEntry?.reps ?? 10);
  const [submitted, setSubmitted] = useState(false);

  const alreadyLogged = !!todayEntry;
  const showSummary = alreadyLogged || submitted;

  const handleSubmit = () => {
    onLog({ pain, swelling: pain >= 3 ? 1 : 0, mobility, symmetry: todayEntry?.symmetry ?? 65, reps });
    setSubmitted(true);
  };

  if (showSummary) {
    const displayEntry = submitted ? { pain, mobility, reps } : { pain: todayEntry!.pain, mobility: todayEntry!.mobility, reps: todayEntry!.reps ?? 0 };
    return (
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Feather name="check-circle" size={13} color={c.secondary} />
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.secondary, flex: 1 }}>
          Schmerz {displayEntry.pain} · ROM {displayEntry.mobility}% · {displayEntry.reps} Wdh.
        </Text>
        <Pressable
          onPress={onNavigateDetail}
          accessibilityRole="button"
          accessibilityLabel="Werte aktualisieren"
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.tertiary }}>Aktualisieren →</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <StepperCell label="Schmerz" value={pain} min={0} max={10} step={1} onChange={setPain} c={c} />
        <StepperCell label="ROM %" value={mobility} min={0} max={100} step={5} onChange={setMobility} c={c} />
        <StepperCell label="Wdh." value={reps} min={0} max={50} step={5} onChange={setReps} c={c} />
      </View>
      <Pressable
        onPress={handleSubmit}
        accessibilityRole="button"
        accessibilityLabel="Reha-Werte speichern"
        style={({ pressed }) => ({
          marginTop: 10,
          backgroundColor: c.ink,
          borderRadius: 10,
          paddingVertical: 10,
          alignItems: "center",
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: "#fff" }}>
          Werte speichern
        </Text>
      </Pressable>
    </View>
  );
}

// ─── End rehab quick-log components ───────────────────────────────────────────

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },

  greeting: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    letterSpacing: -0.5,
    marginTop: 16,
    marginBottom: 12,
  },

  scoreTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  scoreNumRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 6,
  },
  scoreNum: {
    fontFamily: "Inter_700Bold",
    fontSize: 48,
    letterSpacing: -1.5,
    lineHeight: 52,
  },
  scoreMax: {
    fontFamily: "Inter_500Medium",
    fontSize: 16,
    marginBottom: 8,
    marginLeft: 2,
  },
  scoreStatus: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    marginTop: 2,
  },
  scorePillarsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  scorePillarCol: {
    flex: 1,
    gap: 6,
  },
  scorePillarTrack: {
    height: 5,
    borderRadius: 3,
    overflow: "hidden",
  },
  scorePillarFill: {
    height: 5,
    borderRadius: 3,
  },
  scorePillarLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },

  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    marginTop: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cardEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  cardBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    lineHeight: 21,
  },
  confChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  confChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    letterSpacing: 0.1,
  },

  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 12,
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  actionReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },

  quickRow: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 4,
  },
  quickItem: { alignItems: "center", width: 64 },
  quickCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 7,
  },
  quickLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
  },

  coachCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 20,
    padding: 16,
    marginTop: 16,
  },
  coachAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  coachTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
    letterSpacing: -0.2,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  roleBadgeTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    color: "rgba(255,255,255,0.7)",
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 36,
  },
  pickerHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  pickerTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  pickerSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 16,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    marginBottom: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pickerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerRowLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14.5,
    letterSpacing: -0.1,
  },
  pickerRowSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    marginTop: 1,
  },
  coachSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.7)",
    marginTop: 3,
    lineHeight: 18,
  },
});
