import { Feather } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSpeech } from "@/hooks/useSpeech";
import { useSpeechSettings } from "@/hooks/useSpeechSettings";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

import { VoiceCaptureBar } from "@/components/VoiceCaptureBar";
import { UpgradeGate } from "@/components/UpgradeGate";
import { ConsentGate } from "@/components/ConsentGate";
import { LogoMark } from "@/components/Logo";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { EntryView, ErrorState, tapFeedback } from "@/components/ui";
import { CoachMark } from "@/components/CoachMark";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { buildDailyOperatingPlan } from "@/lib/dailyPlan";
import { PILLAR_META } from "@/lib/scoreEngine";
import { useColors } from "@/hooks/useColors";
import {
  buildRehabCoachContext,
  coachContextEntry,
  supplementReminderHint,
  skippedSupplementHint,
  coachRole as resolveRole,
  COACH_ROLE_ORDER,
  COACH_ROLES,
  dailySummary,
  explainPartnerRecommendation,
  explainProductRecommendation,
  explainProtocolRecommendation,
  generateCoachResponse,
  suggestedQuestions,
} from "@/lib/coach";
import { protocolProvider } from "@/lib/providers";
import {
  currentPhase,
  latestEntry as rehabLatestEntry,
  rehabDailyRecommendation,
} from "@/lib/rehabEngine";
import { buildCoachContextDTO, extractMemoryUpdates, streamCoachMessage, type ConversationTurn } from "@/lib/coachStream";
import { SEED_ARTICLES, getTodaySeedArticle } from "@/lib/seedArticles";
import { coachRole as resolveCoachRole } from "@/lib/coach";
import { buildScoreSeries } from "@/lib/scoreEngine";
import { aiProcessingConsentGranted, CONSENT_BLOCK_IDS } from "@/lib/consentGates";
import { CoachChip, CoachMessage } from "@/lib/types";
import { buildLoopHintLine, buildSupplementAliasIndex, computeActiveLoops } from "@/lib/loopEngine";
import { perSupplementAdherence } from "@/lib/pillarEngines";
import { usePaywallTriggers } from "@/hooks/usePaywallTriggers";

const FREE_COACH_LIMIT = 5;

/** Returns the ISO week key for a given YYYY-MM-DD date string, e.g. "2026-W27". */
function isoWeekKey(dateStr: string): string {
  const d = new Date(dateStr);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - day);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

function CompactRoleSelector({
  coachRole,
  setCoachRole,
  role,
}: {
  coachRole: string;
  setCoachRole: (id: any) => void;
  role: ReturnType<typeof resolveRole>;
}) {
  const c = useColors();
  const [expanded, setExpanded] = React.useState(false);

  return (
    <View style={{ marginBottom: 16 }}>
      <Pressable
        onPress={() => { tapFeedback(); setExpanded((v) => !v); }}
        style={({ pressed }) => [
          {
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            alignSelf: "flex-start",
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 999,
            backgroundColor: c.surfaceSunken,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
          },
          pressed && { opacity: 0.75 },
        ]}
      >
        <Feather name={role.icon as React.ComponentProps<typeof Feather>["name"]} size={13} color={c.ink} />
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>{role.label}</Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
          {expanded ? "Schließen" : "Modus ändern"}
        </Text>
        <Feather name={expanded ? "chevron-up" : "chevron-down"} size={13} color={c.tertiary} />
      </Pressable>

      {expanded ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {COACH_ROLE_ORDER.map((rid) => {
            const r = COACH_ROLES[rid];
            const active = rid === coachRole;
            return (
              <Pressable
                key={rid}
                onPress={() => {
                  tapFeedback();
                  setCoachRole(rid);
                  setExpanded(false);
                }}
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingVertical: 7,
                    paddingHorizontal: 12,
                    borderRadius: 999,
                    borderWidth: StyleSheet.hairlineWidth,
                    backgroundColor: active ? c.ink : c.surface,
                    borderColor: active ? c.ink : c.border,
                  },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Feather name={r.icon as React.ComponentProps<typeof Feather>["name"]} size={13} color={active ? "#fff" : c.secondary} />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: active ? "#fff" : c.ink }}>
                  {r.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const QUICK: { label: string; icon: React.ComponentProps<typeof Feather>["name"]; value: string }[] = [
  { label: "Erklär warum", icon: "help-circle", value: "Warum ist mein Score heute so?" },
  { label: "Plan anpassen", icon: "sliders", value: "Pass meinen Plan an" },
  { label: "Erledigt", icon: "check", value: "Ich habe das erledigt" },
  { label: "Schlechter", icon: "frown", value: "Ich fühle mich heute schlechter" },
];

export default function CoachScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    score,
    lifeScore,
    history,
    today,
    profile,
    consents,
    coachMessages,
    addCoachMessage,
    updateCoachMessage,
    shopRecommendations,
    rehabCase,
    rehabEntries,
    rehabLastSeenPhase,
    markRehabPhaseSeen,
    activeTravelPlan,
    coachRole,
    setCoachRole,
    coachMemory,
    coachDailyUsage,
    updateCoachMemory,
    incrementCoachUsage,
    demoMode,
    healthProfile,
    toggleConsent,
    loopSuggestions,
    fuelIntakes,
    userSupplements,
    reminderTime,
  } = useFoodLoop();

  // Weakest pillar — derived deterministically from score.
  const weakestPillarKey = React.useMemo(() => {
    if (!score) return null;
    const entries = Object.entries(score.pillars) as Array<[string, { score: number }]>;
    if (entries.length === 0) return null;
    return entries.reduce(
      (worst, [key, val]) =>
        val.score < (score.pillars[worst as keyof typeof score.pillars]?.score ?? 100) ? key : worst,
      entries[0]![0],
    );
  }, [score]);

  // Today's article for chip injection — fetched from DB via API keyed to weakest pillar.
  const [todayArticle, setTodayArticle] = React.useState<{
    id: string;
    title: string;
    category: string;
  } | null>(null);

  React.useEffect(() => {
    const PILLAR_CATEGORY: Record<string, string> = {
      recover: "Regeneration",
      mind: "Stress",
      move: "Training",
      fuel: "Ernährung",
    };
    const pillar = weakestPillarKey ?? "recover";
    const BASE_URL = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");
    void (async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/articles/today?pillar=${pillar}`, {
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown>;
          if (data?.id && data?.title) {
            setTodayArticle({
              id: data.id as string,
              title: data.title as string,
              category: (data.category as string | undefined) ?? "Regeneration",
            });
            return;
          }
        }
      } catch { /* fall through to seed */ }
      // Seed fallback — same pillar-category mapping
      const targetCategory = PILLAR_CATEGORY[pillar] ?? "Regeneration";
      const matched = SEED_ARTICLES.find((a) => a.category === targetCategory);
      const seed = matched ?? getTodaySeedArticle();
      setTodayArticle({ id: seed.id, title: seed.title, category: seed.category });
    })();
  }, [weakestPillarKey]);

  /** Free-tier weekly limit (bypassed in demo mode). */
  const thisWeek = isoWeekKey(today.date);
  const weekMsgCount = coachDailyUsage.date === thisWeek ? coachDailyUsage.count : 0;
  const isAtLimit = !demoMode && weekMsgCount >= FREE_COACH_LIMIT;

  // ── Trigger 2: Coach-Limit Upgrade Card ──────────────────────────────────
  const { shouldShowPaywallTrigger, markPaywallShown, markPaywallDismissed } = usePaywallTriggers();
  // null = not yet evaluated; true = show card; false = dismissed
  const [coachLimitCardVisible, setCoachLimitCardVisible] = React.useState<boolean | null>(null);
  const coachLimitChecked = React.useRef(false);
  React.useEffect(() => {
    if (!isAtLimit || coachLimitChecked.current) return;
    coachLimitChecked.current = true;
    const shouldShow = shouldShowPaywallTrigger("coach_limit");
    setCoachLimitCardVisible(shouldShow);
    if (shouldShow) markPaywallShown("coach_limit");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAtLimit]);

  const plan = React.useMemo(
    () => buildDailyOperatingPlan(today, history, score, profile.primaryGoal ?? "balanced"),
    [today, history, score, profile.primaryGoal],
  );
  const role = resolveRole(coachRole);
  const { isSignedIn, getToken } = useAuth();
  const aiConsent = aiProcessingConsentGranted(consents);

  // Proactive, day-accompanying entry — derived from the live score + active
  // role + the real clock. Deterministic for a given hour/weekday/score/role.
  const entry = React.useMemo(() => {
    const now = new Date();
    const weekScores = buildScoreSeries(history, 7).map((s) => s.total);
    const activeLoops = computeActiveLoops(
      loopSuggestions,
      fuelIntakes,
      today.date,
      buildSupplementAliasIndex(userSupplements),
    );
    const loopHint = buildLoopHintLine(activeLoops) ?? undefined;
    const supplementHint =
      supplementReminderHint(userSupplements, fuelIntakes, today.date, now.getHours(), reminderTime) ??
      undefined;
    const skipHint =
      skippedSupplementHint(perSupplementAdherence(userSupplements, fuelIntakes, history)) ??
      undefined;
    return coachContextEntry(score, coachRole, {
      hour: now.getHours(),
      weekday: now.getDay(),
      weekScores,
      loopHint,
      supplementHint,
      skipHint,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score, coachRole, history, loopSuggestions, fuelIntakes, userSupplements, reminderTime, today.date]);
  const { intent, productId, partnerId, protocolId, q } = useLocalSearchParams<{ intent?: string; productId?: string; partnerId?: string; protocolId?: string; q?: string }>();

  // Build a compact, read-only rehab snapshot for the Coach when an active
  // case exists. This is derived purely from engine outputs — the Coach reads
  // it but never re-derives or contradicts the daily recommendation.
  const rehabCtx = useMemo(() => {
    if (!rehabCase || !rehabCase.active) return null;
    const entry = rehabLatestEntry(rehabEntries, score.date);
    const rec = rehabDailyRecommendation({
      caseType: rehabCase.type,
      entry,
      recoverScore: score.pillars.recover.score,
    });
    const { phase, weeks, gated, gateReason } = currentPhase(rehabCase, entry, score.date);
    const lastSeen = rehabLastSeenPhase[rehabCase.id];
    const phaseChanged = !!lastSeen && lastSeen !== phase.label;
    const prevPhaseLabel = phaseChanged ? lastSeen : null;
    return buildRehabCoachContext(rehabCase, entry, rec, weeks, phase.label, phase.focus, {
      gated,
      gateReason,
      phaseChanged,
      prevPhaseLabel,
    });
  }, [rehabCase, rehabEntries, score.date, score.pillars.recover.score, rehabLastSeenPhase]);

  // Phase-seen is intentionally NOT marked here at build-time, so the
  // phaseChanged flag stays true until the user actually receives a reply
  // that mentions the transition. It is marked inside respondDeterministic
  // after the rehab-reply bubble is delivered.
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [llmFailed, setLlmFailed] = useState(false);
  const [retryQ, setRetryQ] = useState("");
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  // ids created in this session animate their typing; persisted ones do not.
  const liveIds = useRef<Set<string>>(new Set()).current;
  // guard so deep-linked explanations are only injected once per id.
  const handledProduct = useRef<string | null>(null);
  const handledPartner = useRef<string | null>(null);
  const handledProtocol = useRef<string | null>(null);
  // Whether to auto-open the mic when the screen mounts via intent=voice.
  const voiceAutoStart = intent === "voice";
  // Proactive entry banner — dismissible, day-keyed so it resets the next day.
  const [proactiveDismissedDay, setProactiveDismissedDay] = React.useState<string | null>(null);
  const proactiveDismissed = proactiveDismissedDay === today.date;

  useEffect(() => {
    if (intent === "ask") {
      if (q) setInput(q);
      const t = setTimeout(() => inputRef.current?.focus(), 350);
      return () => clearTimeout(t);
    }
  }, [intent, q]);

  // Voice transcript → send through the exact same coach pipeline as typed messages.
  const onTranscript = useCallback(
    (text: string) => {
      send(text);
    },
    // send is stable within a render; eslint-disable needed because it closes over mutable refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Deep-link: product detail "Coach fragen" → explain that recommendation.
  useEffect(() => {
    if (!productId || handledProduct.current === productId) return;
    const rec = shopRecommendations.find((r) => r.product.id === productId);
    if (!rec) return;
    handledProduct.current = productId;
    const res = explainProductRecommendation(rec, score, demoPartners, consents);
    addCoachMessage({
      id: `u_${Date.now()}`,
      role: "user",
      text: `Warum empfiehlst du mir ${rec.product.name}?`,
      timestamp: Date.now(),
    });
    setThinking(true);
    setTimeout(() => {
      const id = `a_${Date.now()}`;
      liveIds.add(id);
      addCoachMessage({
        id,
        role: "assistant",
        text: res.text,
        timestamp: Date.now(),
        chips: res.chips.length ? res.chips : undefined,
      });
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    }, 550);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, shopRecommendations]);

  // Deep-link: partner profile "Coach fragen" → explain that partner recommendation.
  useEffect(() => {
    if (!partnerId || handledPartner.current === partnerId) return;
    const partner = demoPartners.find((p) => p.id === partnerId);
    if (!partner) return;
    handledPartner.current = partnerId;
    const res = explainPartnerRecommendation(partner, score);
    addCoachMessage({
      id: `u_${Date.now()}`,
      role: "user",
      text: `Warum empfiehlst du mir ${partner.name}?`,
      timestamp: Date.now(),
    });
    setThinking(true);
    setTimeout(() => {
      const id = `a_${Date.now()}`;
      liveIds.add(id);
      addCoachMessage({
        id,
        role: "assistant",
        text: res.text,
        timestamp: Date.now(),
        chips: res.chips.length ? res.chips : undefined,
      });
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    }, 550);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerId]);

  // Deep-link: protocol player "Coach fragen" → explain that protocol recommendation.
  useEffect(() => {
    if (!protocolId || handledProtocol.current === protocolId) return;
    const protocol = protocolProvider.get(protocolId);
    if (!protocol) return;
    handledProtocol.current = protocolId;
    const res = explainProtocolRecommendation(protocol, score);
    addCoachMessage({
      id: `u_${Date.now()}`,
      role: "user",
      text: `Warum empfiehlst du mir das Protokoll „${protocol.title}"?`,
      timestamp: Date.now(),
    });
    setThinking(true);
    setTimeout(() => {
      const id = `a_${Date.now()}`;
      liveIds.add(id);
      addCoachMessage({
        id,
        role: "assistant",
        text: res.text,
        timestamp: Date.now(),
        chips: res.chips.length ? res.chips : undefined,
      });
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    }, 550);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [protocolId]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  // useBottomTabBarHeight() returns the full rendered tab bar height including
  // the safe-area inset, so we use it directly as the composer's paddingBottom.
  // Falls back to a platform-safe estimate when called outside a tab navigator.
  let tabBarHeight: number;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    tabBarHeight = useBottomTabBarHeight();
  } catch {
    tabBarHeight = Platform.OS === "web" ? 84 : Platform.OS === "ios" ? 83 : 56;
  }
  const bottomPad = Platform.OS === "web" ? 34 : tabBarHeight;

  const scrollEnd = () => scrollRef.current?.scrollToEnd({ animated: true });

  // Deterministic Coach reply (offline / no-consent / signed-out / error path).
  // Always also the SOURCE of the action-chips, even for LLM answers.
  const respondDeterministic = useCallback(
    (question: string) => {
      const res = generateCoachResponse(
        question,
        score,
        demoPartners,
        shopRecommendations,
        coachRole,
        lifeScore,
        rehabCtx,
        profile,
        consents,
        activeTravelPlan,
        todayArticle,
      );
      const id = `a_${Date.now()}`;
      liveIds.add(id);
      addCoachMessage({
        id,
        role: "assistant",
        text: res.text,
        timestamp: Date.now(),
        chips: res.chips.length ? res.chips : undefined,
        dataSources: res.dataSources,
      });
      // Mark the current rehab phase as seen AFTER the reply is delivered, so
      // phaseChanged stays true until the user actually reads the transition text.
      if (rehabCtx && rehabCase) {
        markRehabPhaseSeen(rehabCase.id, rehabCtx.phaseLabel);
      }
      setThinking(false);
      setTimeout(scrollEnd, 60);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [score, shopRecommendations, coachRole, lifeScore, rehabCtx, profile, consents, activeTravelPlan, rehabCase, todayArticle],
  );

  const send = (text: string) => {
    const t = text.trim();
    if (!t || thinking) return;
    // Free-tier daily limit gate — demo mode bypasses it entirely.
    if (isAtLimit) return;
    setLlmFailed(false);
    addCoachMessage({ id: `u_${Date.now()}`, role: "user", text: t, timestamp: Date.now() });
    setInput("");
    setThinking(true);
    setTimeout(scrollEnd, 80);

    // Update weekly usage counter.
    incrementCoachUsage(isoWeekKey(today.date));

    // Extract preference signals from this message and persist memory updates.
    const memoryPatch = extractMemoryUpdates(t, coachMemory, today.date);
    if (memoryPatch !== coachMemory) updateCoachMemory(memoryPatch);

    // LLM path requires sign-in AND explicit KI-Verarbeitung consent. Otherwise
    // (or on any transport / model error) we fall back to the deterministic Coach.
    if (!isSignedIn || !aiConsent) {
      setTimeout(() => respondDeterministic(t), 450);
      return;
    }

    void runLlm(t);
  };

  // Streams an LLM answer into a live bubble. Chips always come from the
  // deterministic generator; safety overrides and any failure fall back cleanly.
  const runLlm = async (question: string) => {
    // Chips are deterministic — compute once so the LLM bubble carries the same
    // action affordances as the offline Coach.
    const det = generateCoachResponse(
      question,
      score,
      demoPartners,
      shopRecommendations,
      coachRole,
      lifeScore,
      rehabCtx,
      profile,
      consents,
      activeTravelPlan,
      todayArticle,
    );
    const id = `a_${Date.now()}`;
    let opened = false;
    const ensureBubble = () => {
      if (opened) return;
      opened = true;
      setThinking(false);
      addCoachMessage({ id, role: "assistant", text: "", timestamp: Date.now() });
    };

    let token: string | null = null;
    try {
      token = await getToken();
    } catch {
      token = null;
    }
    if (!token) {
      respondDeterministic(question);
      return;
    }

    const context = buildCoachContextDTO({
      score,
      profile,
      roleId: coachRole,
      lifeScore,
      rehabSummary: rehabCtx ? rehabCtx.headline : null,
      memory: coachMemory,
    });
    const extraMedicalFlags = resolveCoachRole(coachRole).extraMedicalFlags;

    // Build multi-turn history from completed messages so the Coach remembers
    // earlier turns in this session (cap at last 6 turns = 3 pairs). The new
    // user message and the streaming assistant bubble are not yet in this
    // closure's `coachMessages`, so no filtering of the current turn is needed.
    const MAX_HISTORY_TURNS = 6;
    const history: ConversationTurn[] = coachMessages
      .filter((m) => m.text.trim().length > 0)
      .map((m): ConversationTurn => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.text,
      }))
      .slice(-MAX_HISTORY_TURNS);

    let acc = "";
    const result = await streamCoachMessage({
      question,
      context,
      extraMedicalFlags,
      history,
      token,
      handlers: {
        onDelta: (delta) => {
          ensureBubble();
          acc += delta;
          updateCoachMessage(id, { text: acc });
          setTimeout(scrollEnd, 30);
        },
        onSafetyOverride: (textOverride) => {
          ensureBubble();
          acc = textOverride;
          updateCoachMessage(id, { text: textOverride });
        },
      },
    });

    if (result.ok) {
      // Attach deterministic chips + dataSources to the finished LLM answer.
      updateCoachMessage(id, {
        chips: det.chips.length ? det.chips : undefined,
        dataSources: det.dataSources,
      });
      setLlmFailed(false);
      setTimeout(scrollEnd, 60);
      return;
    }

    // Safety override produced replacement text but is not "ok" — keep it, just chips.
    if (result.reason === "ai" && acc.length > 0) {
      updateCoachMessage(id, { text: acc, chips: det.chips.length ? det.chips : undefined });
      setThinking(false);
      setTimeout(scrollEnd, 60);
      return;
    }

    // Network failure → deterministic fallback + surface a retry affordance.
    if (result.reason === "network") {
      setRetryQ(question);
      setLlmFailed(true);
    }

    // Any failure with no usable text → deterministic fallback.
    if (opened) {
      updateCoachMessage(id, {
        text: det.text,
        chips: det.chips.length ? det.chips : undefined,
      });
      setThinking(false);
      setTimeout(scrollEnd, 60);
    } else {
      respondDeterministic(question);
    }
  };

  const onChip = (chip: CoachChip) => {
    tapFeedback();
    if (chip.kind === "route") router.push(chip.value as any);
    else send(chip.value);
  };

  const empty = coachMessages.length === 0;
  const { settings: speechSettings } = useSpeechSettings();
  const speech = useSpeech({ rate: speechSettings.rate, voice: speechSettings.voice ?? undefined });

  // Stop any in-progress read-aloud when the Coach role switches so there are
  // no orphaned speakingId references after the role change.
  useEffect(() => {
    speech.stop();
    // speech.stop is stable; only coachRole triggers this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachRole]);

  // Consent gate: show a locked state when AI processing consent is missing.
  // The gate replaces the entire coach screen so no message history leaks.
  if (!aiConsent) {
    return (
      <ConsentGate
        granted={false}
        icon="message-circle"
        title="AI Coach"
        description={"Der AI Coach analysiert deinen Score und gibt personalisierte Erkl\u00e4rungen. Die Verarbeitung l\u00e4uft pseudonymisiert — deine Rohdaten verlassen dein Ger\u00e4t nie."}
        enableLabel="KI-Verarbeitung aktivieren"
        onEnable={() => toggleConsent(CONSENT_BLOCK_IDS.aiProcessing)}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={tabBarHeight}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: 20, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <LogoMark size={26} color={c.ink} style={{ marginRight: 10 }} />
          <ProfileAvatar
            imageUri={healthProfile?.imageUri}
            initials={(profile.displayName ?? "A").trim().split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}
            size={36}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.4 }}>
              AI Coach
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary }}>
              {role.id === "balanced" ? "Erklärt deinen Score · stellt keine Diagnosen" : `Modus: ${role.label} · ${role.short}`}
            </Text>
          </View>
        </View>

        {/* ── Pinned daily summary card ── */}
        <View style={[
          styles.dailySummaryCard,
          { backgroundColor: c.ink, marginBottom: 16 },
        ]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: "rgba(255,255,255,0.55)", letterSpacing: 1 }}>
              DEIN TAG
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 24, color: "#fff", letterSpacing: -0.6 }}>
                {Math.round(score.total)}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.55)" }}>
                {score.category}
              </Text>
            </View>
          </View>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: "rgba(255,255,255,0.82)", lineHeight: 20 }}>
            {plan.goal} — {plan.goalDetail}
          </Text>
          {plan.limitingPillar ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
              <Feather name={PILLAR_META[plan.limitingPillar].icon as any} size={13} color="rgba(255,255,255,0.5)" />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
                {PILLAR_META[plan.limitingPillar].label} braucht Aufmerksamkeit
              </Text>
            </View>
          ) : null}
        </View>

        {/* Compact role selector — tap to expand */}
        <CompactRoleSelector
          coachRole={coachRole}
          setCoachRole={setCoachRole}
          role={role}
        />

        <CoachMark guidanceId="tour:coach" />

        {empty ? (
          <>
            <UpgradeGate
              featureKey="ai_coach_daily_plan"
              teaser={
                <View style={[styles.summaryCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary, marginBottom: 8, letterSpacing: 0.4 }}>
                    {entry.title.toUpperCase()}
                  </Text>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 16, color: c.ink, lineHeight: 24 }} numberOfLines={2}>
                    {entry.response.text}
                  </Text>
                </View>
              }
            >
              <View style={[styles.summaryCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary, marginBottom: 8, letterSpacing: 0.4 }}>
                  {entry.title.toUpperCase()}
                </Text>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 16, color: c.ink, lineHeight: 24 }}>
                  {entry.response.text}
                </Text>
                {entry.response.chips.length > 0 && (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                    {entry.response.chips.map((chip) => (
                      <Pressable
                        key={chip.label}
                        onPress={() => onChip(chip)}
                        style={[styles.entryChip, { borderColor: c.border, borderRadius: c.radius, backgroundColor: c.background }]}
                      >
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>{chip.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </UpgradeGate>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.secondary, marginTop: 24, marginBottom: 12 }}>
              Vorschläge
            </Text>
            <View style={{ gap: 10 }}>
              {suggestedQuestions(coachRole, lifeScore).map((q, idx) => (
                <EntryView key={q} delay={120 + idx * 70}>
                  <Pressable
                    onPress={() => send(q)}
                    style={({ pressed }) => [
                      styles.suggestion,
                      { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Feather name="message-circle" size={16} color={c.ink} />
                    <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>{q}</Text>
                    <Feather name="arrow-up-right" size={16} color={c.tertiary} />
                  </Pressable>
                </EntryView>
              ))}
            </View>
          </>
        ) : (
          <View style={{ gap: 14 }}>
            {/* Proactive entry banner — persists after first message, dismissible per day */}
            {!proactiveDismissed ? (
              <View style={[styles.proactiveBanner, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.tertiary, letterSpacing: 1 }}>
                    {entry.title.toUpperCase()}
                  </Text>
                  <Pressable
                    onPress={() => { tapFeedback(); setProactiveDismissedDay(today.date); }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Tageshinweis schließen"
                  >
                    <Feather name="x" size={15} color={c.tertiary} />
                  </Pressable>
                </View>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13.5, color: c.secondary, lineHeight: 20 }} numberOfLines={3}>
                  {entry.response.text.split("\n")[0]}
                </Text>
                <Pressable
                  onPress={() => send(entry.response.text.split("\n")[0])}
                  style={{ marginTop: 8, alignSelf: "flex-start" }}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12.5, color: c.ink }}>
                    Im Chat fortsetzen →
                  </Text>
                </Pressable>
              </View>
            ) : null}
            {coachMessages.map((m) => (
              <Bubble
                key={m.id}
                message={m}
                animate={m.role === "assistant" && liveIds.has(m.id)}
                onChip={onChip}
                onTick={scrollEnd}
                speechAvailable={speech.available}
                isSpeaking={speech.speakingId === m.id}
                onSpeak={() => speech.speak(m.id, m.text)}
              />
            ))}
            {thinking ? <ThinkingBubble /> : null}
            {isAtLimit && !thinking && coachLimitCardVisible ? (
              <View
                style={{
                  backgroundColor: c.surface,
                  borderRadius: 14,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: c.border,
                  padding: 16,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, letterSpacing: -0.2, flex: 1 }}>
                    {FREE_COACH_LIMIT} von {FREE_COACH_LIMIT} diese Woche genutzt
                  </Text>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      setCoachLimitCardVisible(false);
                      markPaywallDismissed("coach_limit");
                    }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Upgrade-Hinweis schließen"
                  >
                    <Feather name="x" size={16} color={c.tertiary} />
                  </Pressable>
                </View>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
                  Im kostenlosen Plan hast du {FREE_COACH_LIMIT} Coach-Nachrichten pro Woche. Upgrade auf Athlete für unbegrenzte Anfragen, Coaching-Rollen und wöchentliche Reviews.
                </Text>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "center", marginTop: 4 }}>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      setCoachLimitCardVisible(false);
                      markPaywallDismissed("coach_limit");
                      router.push("/membership" as any);
                    }}
                    style={({ pressed }) => [{
                      backgroundColor: c.ink,
                      borderRadius: 10,
                      paddingVertical: 11,
                      paddingHorizontal: 16,
                      flexDirection: "row" as const,
                      alignItems: "center" as const,
                      gap: 6,
                    }, pressed && { opacity: 0.85 }]}
                  >
                    <Feather name="zap" size={14} color="#fff" />
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" }}>
                      7 Tage gratis testen
                    </Text>
                  </Pressable>
                </View>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                  Nächste Woche wird dein Kontingent zurückgesetzt.
                </Text>
              </View>
            ) : isAtLimit && !thinking && coachLimitCardVisible === false ? (
              <View
                style={{
                  backgroundColor: c.surfaceSunken,
                  borderRadius: 12,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: c.border,
                  padding: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Feather name="clock" size={14} color={c.tertiary} />
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, flex: 1 }}>
                  Wochenlimit erreicht — nächste Woche wieder verfügbar.
                </Text>
              </View>
            ) : null}
            {llmFailed && !thinking ? (
              <ErrorState
                compact
                title="KI-Antwort nicht verfügbar"
                message="Verbindung zum Server unterbrochen. Die Antwort oben kommt vom Offline-Coach."
                retryLabel="KI erneut versuchen"
                onRetry={() => {
                  if (!retryQ) return;
                  setLlmFailed(false);
                  setThinking(true);
                  setTimeout(scrollEnd, 80);
                  void runLlm(retryQ);
                }}
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Quick replies + composer */}
      <View
        style={[
          styles.composer,
          { paddingBottom: bottomPad + 12, backgroundColor: c.surfaceTranslucent, borderTopColor: c.border },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
        >
          {QUICK.map((q) => (
            <Pressable
              key={q.label}
              onPress={() => send(q.value)}
              style={({ pressed }) => [
                styles.quick,
                { backgroundColor: c.surface, borderColor: c.borderStrong },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Feather name={q.icon} size={13} color={c.ink} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>{q.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {!isAtLimit && !demoMode ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8, paddingHorizontal: 2 }}>
            <Feather name="message-circle" size={12} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, flex: 1 }}>
              {weekMsgCount} von {FREE_COACH_LIMIT} diese Woche
            </Text>
          </View>
        ) : null}
        {isAtLimit ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8, paddingHorizontal: 2 }}>
            <Feather name="clock" size={12} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, flex: 1 }}>
              Wochenlimit erreicht — nächste Woche wird es zurückgesetzt.
            </Text>
          </View>
        ) : null}

        <View style={styles.inputRow}>
          <VoiceCaptureBar onTranscript={onTranscript} autoStart={voiceAutoStart} />
          <View style={[styles.inputWrap, { backgroundColor: c.surface, borderColor: c.border, flex: 1 }]}>
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              placeholder={isAtLimit ? "Wochenlimit erreicht" : "Frag deinen Coach…"}
              placeholderTextColor={c.tertiary}
              editable={!isAtLimit}
              style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, color: c.ink, paddingVertical: 4, opacity: isAtLimit ? 0.5 : 1 }}
              onSubmitEditing={() => send(input)}
              returnKeyType="send"
            />
            <Pressable
              onPress={() => send(input)}
              disabled={isAtLimit}
              style={[styles.sendBtn, { backgroundColor: input.trim() && !isAtLimit ? c.ink : c.surfaceSunken }]}
              accessibilityRole="button"
              accessibilityLabel="Nachricht senden"
            >
              <Feather name="arrow-up" size={18} color={input.trim() && !isAtLimit ? "#fff" : c.tertiary} />
            </Pressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({
  message,
  animate,
  onChip,
  onTick,
  speechAvailable,
  isSpeaking,
  onSpeak,
}: {
  message: CoachMessage;
  animate: boolean;
  onChip: (chip: CoachChip) => void;
  onTick: () => void;
  speechAvailable: boolean;
  isSpeaking: boolean;
  onSpeak: () => void;
}) {
  const c = useColors();
  const isUser = message.role === "user";
  const done = useTypewriter(message.text, animate, onTick);
  const isComplete = !animate || done.complete;

  return (
    <View style={{ alignSelf: isUser ? "flex-end" : "flex-start", maxWidth: "88%" }}>
      <View
        style={[
          styles.bubble,
          isUser
            ? { backgroundColor: c.ink, borderBottomRightRadius: 6 }
            : { backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6 },
        ]}
      >
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 22, color: isUser ? "#fff" : c.ink }}>
          {animate ? done.shown : message.text}
        </Text>
      </View>

      {!isUser && message.dataSources?.length ? (
        <View style={{ paddingHorizontal: 2, paddingTop: 5 }}>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 15 }}>
            Basierend auf: {message.dataSources.join(" · ")}
          </Text>
        </View>
      ) : null}

      {!isUser && isComplete ? (
        <View style={[styles.chipRow, { alignItems: "center" }]}>
          {speechAvailable && (
            <Pressable
              onPress={() => { tapFeedback(); onSpeak(); }}
              style={({ pressed }) => [
                styles.chip,
                styles.speakBtn,
                {
                  backgroundColor: isSpeaking ? c.ink : c.surface,
                  borderColor: isSpeaking ? c.ink : c.border,
                },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Feather
                name={isSpeaking ? "volume-x" : "volume-2"}
                size={13}
                color={isSpeaking ? "#fff" : c.secondary}
              />
              <Text
                style={{
                  fontFamily: "Inter_500Medium",
                  fontSize: 12,
                  color: isSpeaking ? "#fff" : c.secondary,
                }}
              >
                {isSpeaking ? "Stop" : "Vorlesen"}
              </Text>
            </Pressable>
          )}
          {message.chips?.map((chip) => (
            <Pressable
              key={chip.id}
              onPress={() => onChip(chip)}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: c.surface, borderColor: c.borderStrong },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Feather name={chip.icon as any} size={13} color={c.ink} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>{chip.label}</Text>
              <Feather name={chip.kind === "route" ? "arrow-up-right" : "corner-up-left"} size={12} color={c.tertiary} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Progressive text reveal for new assistant messages. */
function useTypewriter(text: string, animate: boolean, onTick: () => void) {
  const [shown, setShown] = useState(animate ? "" : text);
  const [complete, setComplete] = useState(!animate);

  useEffect(() => {
    if (!animate) {
      setShown(text);
      setComplete(true);
      return;
    }
    let i = 0;
    const step = Math.max(2, Math.round(text.length / 32));
    const id = setInterval(() => {
      i += step;
      if (i >= text.length) {
        setShown(text);
        setComplete(true);
        onTick();
        clearInterval(id);
      } else {
        setShown(text.slice(0, i));
        if (i % (step * 4) === 0) onTick();
      }
    }, 24);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, animate]);

  return { shown, complete };
}

function ThinkingBubble() {
  const c = useColors();
  return (
    <View style={[styles.bubble, { alignSelf: "flex-start", backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6, flexDirection: "row", gap: 6 }]}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 180} color={c.tertiary} />
      ))}
    </View>
  );
}

function Dot({ delay, color }: { delay: number; color: string }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      v.value = 0.7;
      return;
    }
    const t = setTimeout(() => {
      v.value = withRepeat(
        withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      );
    }, delay);
    return () => clearTimeout(t);
  }, [v, delay, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: 0.3 + v.value * 0.7 }));
  return (
    <Animated.View
      style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, marginTop: 4 }, style]}
    />
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 },
  dailySummaryCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 2,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  proactiveBanner: {
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  summaryCard: { padding: 18, borderWidth: StyleSheet.hairlineWidth },
  roleChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderWidth: StyleSheet.hairlineWidth,
  },
  entryChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubble: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  speakBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  composer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sendBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
