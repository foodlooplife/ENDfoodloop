import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, Stack, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import {
  Chip,
  ChipWrap,
  ChoiceTile,
  Field,
  GroupLabel,
  StepShell,
} from "@/components/onboarding/parts";
import { EntryView, PrimaryButton, shadow, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { track } from "@/lib/analytics";
import { goalOptions } from "@/lib/demoData";
import { computeInitialFocus } from "@/lib/initialFocus";
import {
  dailyPatternOptions,
  genderOptions,
  lifeContextOptions,
  makeDefaultHealthProfile,
  problemOptions,
  profileInsights,
  timeBudgetOptions,
} from "@/lib/onboardingData";
import type {
  DailyPatternId,
  Gender,
  HealthProfile,
  LifeContextId,
  PillarKey,
  ProblemTag,
  ScoreCategory,
} from "@/lib/types";

/** Approximate DOB (Jan 1 of birth year) from a plain age input — good enough
 * for a skippable onboarding field; users can enter an exact date later in
 * "Profil vervollständigen". */
function deriveDateOfBirthFromAge(ageStr: string): string {
  const age = parseInt(ageStr, 10);
  if (!Number.isFinite(age) || age <= 0 || age > 120) return "";
  return `${new Date().getFullYear() - age}-01-01`;
}

function ageFromDateOfBirth(dob: string): string {
  const year = parseInt(dob.slice(0, 4), 10);
  if (!Number.isFinite(year)) return "";
  const age = new Date().getFullYear() - year;
  return age > 0 && age < 130 ? String(age) : "";
}

const STEP_TITLES = [
  "Vorteile",
  "Basis",
  "Lebenssituation",
  "Herausforderung",
  "Ziel",
  "Datenquellen",
];

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const CATEGORY_LABEL: Record<ScoreCategory, string> = {
  Low: "Niedrig",
  Caution: "Achtung",
  Balanced: "Ausgeglichen",
  Strong: "Stark",
  Peak: "Spitze",
};

type Phase = "hero" | "steps" | "generating" | "summary";

function toggleIn<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

export default function OnboardingScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    sources,
    toggleSource,
    completeOnboarding,
    hydrated,
    onboarded,
    setSelectedTier,
    setDemoMode,
    setDemoExpiresAt,
  } = useFoodLoop();

  const [phase, setPhase] = useState<Phase>("hero");
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [ageInput, setAgeInput] = useState("");
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [draft, setDraft] = useState<HealthProfile>(() =>
    makeDefaultHealthProfile(),
  );

  useEffect(() => {
    track("onboarding_started");
  }, []);

  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = (Platform.OS === "web" ? 24 : insets.bottom) + 16;

  const canProceed = useMemo(() => {
    if (step === 1) return draft.email != null && draft.email.trim().includes("@");
    if (step === 4) return selectedGoals.length >= 1;
    return true;
  }, [step, draft.email, selectedGoals]);

  const isLast = step === STEP_TITLES.length - 1;

  const next = () => {
    if (!canProceed) return;
    if (isLast) {
      setPhase("generating");
      return;
    }
    setStep((s) => s + 1);
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  const finish = () => {
    const finalProfile: HealthProfile = {
      ...draft,
      dateOfBirth: draft.dateOfBirth || deriveDateOfBirthFromAge(ageInput),
      completedAt: new Date().toISOString().slice(0, 10),
      goalPriorities: selectedGoals.map((id, i) => ({ goalId: id, rank: i + 1 })),
    };
    // Always start on Free — paid tiers require real Stripe checkout and are
    // offered later via the "complete your profile" / membership entry point.
    setSelectedTier("free");
    track("onboarding_completed");
    completeOnboarding(
      {
        displayName: name.trim(),
        primaryGoal: goalOptions.find((g) => g.id === selectedGoals[0])?.label ?? goalOptions[0].label,
        trainingLevel: draft.training.level,
        dietaryStyle: draft.nutrition.dietType,
      },
      finalProfile,
    );
    router.replace("/(tabs)");
  };

  const handleStartDemo = React.useCallback(() => {
    const topGoal = goalOptions[0];
    const defaultProfile: HealthProfile = {
      ...draft,
      completedAt: new Date().toISOString().slice(0, 10),
      goalPriorities: [{ goalId: topGoal.id, rank: 1 }],
    };
    // Local estimate — useDemoSync (mounted app-wide) refreshes this against
    // the server-authoritative value for signed-in users right after mount.
    const localExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    setDemoMode(true);
    setDemoExpiresAt(localExpiresAt);
    setSelectedTier("free");
    track("demo_mode_started");
    completeOnboarding(
      {
        displayName: "Demo",
        primaryGoal: topGoal.label,
        trainingLevel: "beginner",
        dietaryStyle: "balanced",
      },
      defaultProfile,
    );
    router.replace("/(tabs)");
  }, [draft, setDemoMode, setDemoExpiresAt, setSelectedTier, completeOnboarding, router]);

  if (hydrated && onboarded) {
    return <Redirect href="/(tabs)" />;
  }

  if (phase === "hero") {
    return (
      <Hero
        onStart={() => {
          setPhase("steps");
          setStep(0);
        }}
        onStartDemo={handleStartDemo}
      />
    );
  }

  if (phase === "generating") {
    return <Generating onDone={() => setPhase("summary")} />;
  }

  if (phase === "summary") {
    return (
      <Summary
        profile={draft}
        goalIds={selectedGoals}
        name={name}
        onStart={finish}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingTop: topPad + 8, paddingHorizontal: 20 }}>
        <View style={styles.brandRow}>
          <LogoMark size={28} color={c.ink} />
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 17,
              color: c.ink,
              letterSpacing: -0.3,
            }}
          >
            FoodLoop
          </Text>
          <Pressable onPress={back} hitSlop={10} style={{ marginLeft: "auto" }}>
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 14,
                color: c.tertiary,
              }}
            >
              Zurück
            </Text>
          </Pressable>
        </View>

        <View style={styles.progress}>
          {STEP_TITLES.map((_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 999,
                backgroundColor: i <= step ? c.ink : c.surfaceSunken,
              }}
            />
          ))}
        </View>
        <Text
          style={{
            fontFamily: "Inter_500Medium",
            fontSize: 13,
            color: c.tertiary,
            marginTop: 12,
          }}
        >
          Schritt {step + 1} von {STEP_TITLES.length} · {STEP_TITLES[step]}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 18,
          paddingBottom: 24,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <EntryView key={step} duration={420} distance={12}>
          {step === 0 && <BenefitsStep />}

          {step === 1 && (
            <StepShell
              title="Wie erreichen wir dich?"
              subtitle="Nur deine E-Mail ist nötig — alles andere kannst du jederzeit später ergänzen."
            >
              <Field
                label="Wie sollen wir dich nennen? (optional)"
                value={name}
                onChangeText={setName}
                placeholder="Vorname"
                autoFocus
              />
              <Field
                label="E-Mail"
                value={draft.email ?? ""}
                onChangeText={(t) => setDraft((d) => ({ ...d, email: t }))}
                placeholder="du@beispiel.de"
                keyboardType="default"
              />

              <GroupLabel>Für eine genauere Baseline (optional)</GroupLabel>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Alter"
                    value={ageInput}
                    onChangeText={setAgeInput}
                    placeholder="30"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Größe (cm)"
                    value={draft.body.heightCm != null ? String(draft.body.heightCm) : ""}
                    onChangeText={(t) =>
                      setDraft((d) => ({
                        ...d,
                        body: { ...d.body, heightCm: t.trim() ? Number(t) || null : null },
                      }))
                    }
                    placeholder="175"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Gewicht (kg)"
                    value={draft.body.weightKg != null ? String(draft.body.weightKg) : ""}
                    onChangeText={(t) =>
                      setDraft((d) => ({
                        ...d,
                        body: { ...d.body, weightKg: t.trim() ? Number(t) || null : null },
                      }))
                    }
                    placeholder="70"
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <GroupLabel>Geschlecht (optional)</GroupLabel>
              <ChipWrap>
                {genderOptions.map((g) => (
                  <Chip
                    key={g.id}
                    label={g.label}
                    active={draft.gender === g.id}
                    onPress={() => setDraft((d) => ({ ...d, gender: g.id as Gender }))}
                  />
                ))}
              </ChipWrap>
            </StepShell>
          )}

          {step === 2 && (
            <StepShell
              title="Wie sieht dein Alltag aus?"
              subtitle="Damit deine Empfehlungen realistisch für deine Lebenssituation sind."
            >
              <View style={{ gap: 10 }}>
                {lifeContextOptions.map((o) => (
                  <ChoiceTile
                    key={o.id}
                    icon={o.icon}
                    label={o.label}
                    detail={o.detail}
                    active={draft.lifeContext === o.id}
                    onPress={() =>
                      setDraft((d) => ({ ...d, lifeContext: o.id as LifeContextId }))
                    }
                  />
                ))}
              </View>

              <GroupLabel>Wie tickst du im Tagesverlauf?</GroupLabel>
              <View style={{ gap: 10 }}>
                {dailyPatternOptions.map((o) => (
                  <ChoiceTile
                    key={o.id}
                    icon={o.icon}
                    label={o.label}
                    detail={o.detail}
                    active={draft.dailyPattern === o.id}
                    onPress={() =>
                      setDraft((d) => ({ ...d, dailyPattern: o.id as DailyPatternId }))
                    }
                  />
                ))}
              </View>

              <GroupLabel>Wie viel Zeit hast du realistisch pro Tag?</GroupLabel>
              <ChipWrap>
                {timeBudgetOptions.map((o) => (
                  <Chip
                    key={o.minutes}
                    label={o.label}
                    active={draft.availableMinutesPerDay === o.minutes}
                    onPress={() =>
                      setDraft((d) => ({ ...d, availableMinutesPerDay: o.minutes }))
                    }
                  />
                ))}
              </ChipWrap>
            </StepShell>
          )}

          {step === 3 && (
            <StepShell
              title="Was fühlt sich gerade am schwersten an?"
              subtitle="Wähle, was gerade zutrifft — das hilft dem Coach, direkt am Richtigen anzusetzen. Optional."
            >
              <GroupLabel>Herausforderungen</GroupLabel>
              <ChipWrap>
                {problemOptions.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.label}
                    active={draft.problems.includes(o.id)}
                    onPress={() =>
                      setDraft((d) => ({
                        ...d,
                        problems: toggleIn(d.problems, o.id) as ProblemTag[],
                      }))
                    }
                  />
                ))}
              </ChipWrap>
            </StepShell>
          )}

          {step === 4 && (
            <StepShell
              title="Was ist dein Fokus?"
              subtitle="Wähle bis zu drei Ziele — in der Reihenfolge, in der sie dir wichtig sind. Dein Ziel gewichtet Empfehlungen, der Biological Score bleibt davon unberührt."
            >
              <View style={{ gap: 10 }}>
                {goalOptions.map((g) => {
                  const rank = selectedGoals.indexOf(g.id);
                  const active = rank >= 0;
                  const full = selectedGoals.length >= 3;
                  return (
                    <ChoiceTile
                      key={g.id}
                      icon={g.icon}
                      label={g.label}
                      detail={active ? `${g.detail} · Priorität ${rank + 1}` : g.detail}
                      active={active}
                      onPress={() => {
                        if (!active && full) return;
                        setSelectedGoals((prev) => toggleIn(prev, g.id));
                      }}
                    />
                  );
                })}
              </View>
            </StepShell>
          )}

          {step === 5 && (
            <StepShell
              title="Verbinde deine Daten"
              subtitle="Optional — je mehr Quellen, desto höher die Konfidenz deines Scores. Du kannst das jederzeit später erledigen."
            >
              <View
                style={[
                  styles.panel,
                  { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
                ]}
              >
                {sources.map((s, i) => (
                  <View
                    key={s.id}
                    style={[
                      styles.sourceRow,
                      i < sources.length - 1 && {
                        borderBottomColor: c.border,
                        borderBottomWidth: StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <View style={[styles.sourceIcon, { backgroundColor: c.backgroundAlt }]}>
                      <Feather name="activity" size={16} color={c.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        {s.name}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                        Zuverlässigkeit {Math.round(s.reliability * 100)}%
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => toggleSource(s.id)}
                      style={[
                        styles.sourceBtn,
                        { backgroundColor: s.connected ? c.surfaceSunken : c.ink },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: "Inter_600SemiBold",
                          fontSize: 13,
                          color: s.connected ? c.ink : "#fff",
                        }}
                      >
                        {s.connected ? "Aktiv" : "Verbinden"}
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            </StepShell>
          )}
        </EntryView>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: bottomPad }}>
        <PrimaryButton
          label={isLast ? "AI-Profil erstellen" : "Weiter"}
          icon={isLast ? "zap" : "arrow-right"}
          onPress={next}
          color={canProceed ? c.ink : c.tertiary}
        />
      </View>
    </View>
  );
}

function Hero({
  onStart,
  onStartDemo,
}: {
  onStart: () => void;
  onStartDemo: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = (Platform.OS === "web" ? 24 : insets.bottom) + 16;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingTop: topPad + 40,
          justifyContent: "center",
        }}
        showsVerticalScrollIndicator={false}
      >
        <EntryView>
          <View style={{ alignItems: "center" }}>
            <LogoMark size={64} color={c.ink} />
            <Text
              style={{
                fontFamily: "Inter_700Bold",
                fontSize: 32,
                color: c.ink,
                letterSpacing: -0.9,
                marginTop: 22,
                lineHeight: 38,
                textAlign: "center",
              }}
            >
              Dein Körper,{"\n"}endlich erklärt.
            </Text>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 15,
                color: c.secondary,
                marginTop: 12,
                lineHeight: 22,
                textAlign: "center",
                maxWidth: 320,
              }}
            >
              In etwa einer Minute erstellen wir deinen ersten Biological
              Score und einen Plan für heute.
            </Text>
          </View>
        </EntryView>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: bottomPad, gap: 10 }}>
        <PrimaryButton label="Los geht's" icon="arrow-right" onPress={onStart} />
        <Pressable
          onPress={onStartDemo}
          accessibilityRole="button"
          accessibilityLabel="FoodLoop 30 Tage kostenlos als Demo testen"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            paddingVertical: 14,
            paddingHorizontal: 20,
            borderRadius: c.radius,
            borderWidth: 1.5,
            borderColor: c.border,
            backgroundColor: c.surface,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Feather name="play" size={15} color={c.ink} />
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 15,
              color: c.ink,
              letterSpacing: -0.2,
            }}
          >
            30 Tage kostenlos testen
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const BENEFITS = [
  { icon: "zap", label: "Täglicher Biological Score", detail: "4 Säulen: Recover, Move, Fuel, Mind" },
  { icon: "message-circle", label: "AI Coach, der erklärt", detail: "Kein Rätselraten — nur klare Gründe" },
  { icon: "target", label: "Ein Fokus statt 20 Baustellen", detail: "Wir priorisieren, was jetzt zählt" },
  { icon: "lock", label: "Streng privat", detail: "Du besitzt deine Daten, immer" },
];

function BenefitsStep() {
  const c = useColors();
  return (
    <StepShell
      title="Was dich erwartet"
      subtitle="FoodLoop macht deine Gesundheit messbar — ohne Fachjargon, ohne Rätselraten."
    >
      <View style={{ gap: 10 }}>
        {BENEFITS.map((b) => (
          <View
            key={b.label}
            style={[
              styles.pillarRow,
              { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
            ]}
          >
            <View style={[styles.pillarIcon, { backgroundColor: c.backgroundAlt }]}>
              <Feather name={b.icon as any} size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                {b.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                {b.detail}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </StepShell>
  );
}

const GEN_STEPS: { label: string; detail: string; icon: string }[] = [
  { label: "Recover analysiert",   detail: "Schlaf, HRV & Erholung werden ausgewertet",   icon: "moon" },
  { label: "Move kalibriert",      detail: "Training, Schritte & Leistungskurve berechnet", icon: "activity" },
  { label: "Fuel personalisiert",  detail: "Makros, Mikros & Energiebedarf abgestimmt",    icon: "coffee" },
  { label: "Mind verankert",       detail: "Fokus, Stimmung & Stressresistenz modelliert", icon: "wind" },
  { label: "Biological Score live",detail: "Dein persönlicher Score ist bereit",           icon: "zap" },
];

const GEN_FACTS = [
  "Dein Herz schlägt ~100.000× am Tag — jeder Schlag hinterlässt einen Datenpunkt.",
  "Schon 7 Minuten Bewegung senken deinen Cortisolspiegel messbar.",
  "Die meisten Menschen unterschätzen ihren Schlafbedarf um 90 Minuten.",
  "Dein Darmmikrobiom beeinflusst deine Stimmung stärker als jedes Supplement.",
  "Eine einzige schlechte Nacht senkt kognitive Leistung um bis zu 30 %.",
  "Regelmäßige Mahlzeitenzeiten verbessern die Schlafqualität nachweislich.",
];

const STEP_MS = 700;
const TOTAL_MS = GEN_STEPS.length * STEP_MS + 300;

function Generating({ onDone }: { onDone: () => void }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [step, setStep]     = useState(0);
  const [factIdx, setFactIdx] = useState(0);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  const progress  = useSharedValue(0);
  const rot       = useSharedValue(0);
  const pulse     = useSharedValue(0);
  const factOpacity = useSharedValue(1);

  useEffect(() => {
    if (!reduce) {
      rot.value = withRepeat(
        withTiming(1, { duration: 4200, easing: Easing.linear }), -1,
      );
      pulse.value = withRepeat(
        withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }), -1, true,
      );
    }

    progress.value = withTiming(1, {
      duration: TOTAL_MS - 200,
      easing: Easing.out(Easing.quad),
    });

    const stepTimers = GEN_STEPS.map((_, i) =>
      setTimeout(() => setStep(i), i * STEP_MS),
    );
    const doneTimer = setTimeout(() => onDoneRef.current(), TOTAL_MS);

    let factTimer: ReturnType<typeof setTimeout>;
    const cycleFact = (nextIdx: number) => {
      factOpacity.value = withTiming(0, { duration: 300 }, () => {
        runOnJS(setFactIdx)(nextIdx % GEN_FACTS.length);
        factOpacity.value = withTiming(1, { duration: 400 });
      });
      factTimer = setTimeout(() => cycleFact(nextIdx + 1), 3200);
    };
    factTimer = setTimeout(() => cycleFact(1), 3200);

    return () => {
      stepTimers.forEach(clearTimeout);
      clearTimeout(doneTimer);
      clearTimeout(factTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  const ringStyle  = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value * 360}deg` }],
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.07 }],
    opacity: 0.55 + pulse.value * 0.45,
  }));
  const barStyle   = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%` as any,
  }));
  const factStyle  = useAnimatedStyle(() => ({ opacity: factOpacity.value }));

  const pct = Math.round(((step + 1) / GEN_STEPS.length) * 100);
  const R   = 80;

  return (
    <View style={[styles.center, { backgroundColor: c.background, paddingHorizontal: 32 }]}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Orbital ring + nodes */}
      <View style={{ width: 224, height: 224, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={[styles.ring, { borderColor: c.border }, ringStyle]}>
          <View style={[styles.ringDot, { backgroundColor: c.ink, top: -4, left: 96 }]} />
        </Animated.View>

        {GEN_STEPS.map((s, i) => {
          const rad = ((i / GEN_STEPS.length) * 2 * Math.PI) - Math.PI / 2;
          const x   = Math.cos(rad) * R;
          const y   = Math.sin(rad) * R;
          const done = i <= step;
          return (
            <View
              key={s.icon}
              style={[
                styles.node,
                {
                  transform: [{ translateX: x }, { translateY: y }],
                  backgroundColor: done ? c.ink : c.surface,
                  borderColor:     done ? c.ink : c.border,
                },
              ]}
            >
              <Feather name={s.icon as any} size={15} color={done ? "#fff" : c.tertiary} />
            </View>
          );
        })}

        <Animated.View style={pulseStyle}>
          <LogoMark size={50} color={c.ink} />
        </Animated.View>
      </View>

      {/* Title */}
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 23, color: c.ink, letterSpacing: -0.6, marginTop: 36, textAlign: "center", lineHeight: 30 }}>
        Dein Health-Profil{"\n"}wird gerade erstellt …
      </Text>

      {/* Current step */}
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: c.ink, marginTop: 14, textAlign: "center" }}>
        {GEN_STEPS[step].label}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.tertiary, marginTop: 3, textAlign: "center" }}>
        {GEN_STEPS[step].detail}
      </Text>

      {/* Progress bar */}
      <View style={{ width: "100%", marginTop: 28 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11.5, color: c.tertiary }}>Fortschritt</Text>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11.5, color: c.ink }}>{pct} %</Text>
        </View>
        <View style={{ height: 6, borderRadius: 99, backgroundColor: c.surfaceSunken, overflow: "hidden" }}>
          <Animated.View style={[{ height: 6, borderRadius: 99, backgroundColor: c.ink }, barStyle]} />
        </View>
      </View>

      {/* Step dots */}
      <View style={{ flexDirection: "row", gap: 6, marginTop: 14 }}>
        {GEN_STEPS.map((_, i) => (
          <View
            key={i}
            style={{
              width:  i <= step ? 18 : 6,
              height: 6,
              borderRadius: 99,
              backgroundColor: i <= step ? c.ink : c.border,
            }}
          />
        ))}
      </View>

      {/* Rotating fact */}
      <Animated.View style={[{ marginTop: 36, paddingHorizontal: 4 }, factStyle]}>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, textAlign: "center", lineHeight: 18, fontStyle: "italic" }}>
          💡 {GEN_FACTS[factIdx]}
        </Text>
      </Animated.View>
    </View>
  );
}

function Summary({
  profile,
  goalIds,
  name,
  onStart,
}: {
  profile: HealthProfile;
  goalIds: string[];
  name: string;
  onStart: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { score, recommendations } = useFoodLoop();
  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = (Platform.OS === "web" ? 24 : insets.bottom) + 16;

  const goalPriorities = goalIds.map((id, i) => ({ goalId: id, rank: i + 1 }));
  const focus = useMemo(
    () =>
      computeInitialFocus({
        lifeContext: profile.lifeContext,
        dailyPattern: profile.dailyPattern,
        problems: profile.problems,
        goalPriorities,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.lifeContext, profile.dailyPattern, profile.problems, goalIds],
  );
  const insights = useMemo(
    () => profileInsights({ ...profile, goalPriorities }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, goalIds],
  );
  const rec = recommendations[0];
  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: topPad + 16,
          paddingBottom: bottomPad,
        }}
        showsVerticalScrollIndicator={false}
      >
        <EntryView>
          <View style={{ alignItems: "center" }}>
            <LogoMark size={40} color={c.ink} />
            <Text
              style={{
                fontFamily: "Inter_700Bold",
                fontSize: 26,
                color: c.ink,
                letterSpacing: -0.6,
                marginTop: 14,
                textAlign: "center",
              }}
            >
              {name.trim() ? `${name.trim()}, dein erster Loop steht` : "Dein erster Loop steht"}
            </Text>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 14,
                color: c.secondary,
                marginTop: 8,
                textAlign: "center",
                lineHeight: 20,
              }}
            >
              {focus.focusText}
            </Text>
            <View
              style={[
                styles.confidencePill,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: 999 },
              ]}
            >
              <Feather name="target" size={12} color={c.secondary} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary }}>
                Fokus-Konfidenz {Math.round(focus.confidence * 100)}%
              </Text>
            </View>
          </View>
        </EntryView>

        <EntryView delay={80}>
          <LinearGradient
            colors={[c.surface, c.backgroundAlt]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.scoreCard,
              { borderColor: c.border, borderRadius: c.radiusLg },
              shadow.md,
            ]}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
              Erster Biological Score
            </Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 6 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 54, color: c.ink, letterSpacing: -1.5 }}>
                {score.total}
              </Text>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.secondary, marginBottom: 12 }}>
                {CATEGORY_LABEL[score.category]}
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginBottom: 16 }}>
              Konfidenz {Math.round(score.confidence * 100)}% · berechnet aus deiner 90-Tage-Baseline
            </Text>
            <View style={{ gap: 10 }}>
              {pillarKeys.map((k) => {
                const v = score.pillars[k].score;
                return (
                  <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Text style={{ width: 64, fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
                      {PILLAR_LABEL[k]}
                    </Text>
                    <View style={{ flex: 1, height: 6, borderRadius: 999, backgroundColor: c.surfaceSunken, overflow: "hidden" }}>
                      <View
                        style={{
                          width: `${Math.max(0, Math.min(100, v))}%`,
                          height: "100%",
                          backgroundColor: c.ink,
                          borderRadius: 999,
                        }}
                      />
                    </View>
                    <Text style={{ width: 28, textAlign: "right", fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                      {v}
                    </Text>
                  </View>
                );
              })}
            </View>
          </LinearGradient>
        </EntryView>

        {insights.length > 0 ? (
          <EntryView delay={140}>
            <View style={styles.insightGrid}>
              {insights.map((it) => (
                <View
                  key={it.label}
                  style={[
                    styles.insightCell,
                    { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
                  ]}
                >
                  <Feather name={it.icon as any} size={15} color={c.secondary} />
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, marginTop: 6, letterSpacing: -0.3 }}>
                    {it.value}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 1 }}>
                    {it.label}
                  </Text>
                </View>
              ))}
            </View>
          </EntryView>
        ) : null}

        <EntryView delay={200}>
          <View
            style={[
              styles.recCard,
              { backgroundColor: c.ink, borderRadius: c.radiusLg },
              shadow.md,
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={[styles.recBadge, { backgroundColor: withAlpha("#FFFFFF", 0.16) }]}>
                <Feather name="zap" size={13} color="#fff" />
              </View>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: withAlpha("#FFFFFF", 0.7), letterSpacing: 0.3 }}>
                ERSTE EMPFEHLUNG
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: "#fff", marginTop: 12, letterSpacing: -0.3 }}>
              {rec ? rec.title : PILLAR_LABEL[focus.pillar]}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.75), marginTop: 6, lineHeight: 19 }}>
              {rec ? rec.reason : focus.focusText}
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: "#fff", marginTop: 10 }}>
              → {rec ? rec.action : focus.focusAction}
            </Text>
          </View>
        </EntryView>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: bottomPad }}>
        <PrimaryButton label="In die App starten" icon="arrow-right" onPress={onStart} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  progress: { flexDirection: "row", gap: 5, marginTop: 22 },
  pillarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillarIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  panel: {
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sourceRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  sourceIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  ring: {
    position: "absolute",
    width: 196,
    height: 196,
    borderRadius: 999,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  ringDot: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  node: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  confidencePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scoreCard: {
    padding: 20,
    marginTop: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  insightGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 14,
  },
  insightCell: {
    width: "47.5%",
    flexGrow: 1,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  recCard: {
    padding: 18,
    marginTop: 14,
  },
  recBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
