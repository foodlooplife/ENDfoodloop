import { Feather } from "@expo/vector-icons";
import { Audio, ResizeMode, Video as ExpoVideo } from "expo-av";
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
  Disclaimer,
  Field,
  GroupLabel,
  PriorityList,
  ScaleRow,
  SegmentRow,
  StepShell,
  Stepper,
  ToggleRow,
} from "@/components/onboarding/parts";
import { FeatureCompareModal } from "@/components/onboarding/FeatureCompareModal";
import { PlanCard } from "@/components/onboarding/PlanCard";
import { EntryView, PrimaryButton, shadow, withAlpha } from "@/components/ui";
import { useAuth } from "@clerk/expo";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { track } from "@/lib/analytics";
import { goalOptions, trainingLevels } from "@/lib/demoData";
import { type EntitlementTier, suggestTierForGoal } from "@/lib/featureAccess";
import {
  activityLevelOptions,
  alcoholOptions,
  coachingStyleOptions,
  cookingTimeOptions,
  countryOptions,
  dietTypeOptions,
  equipmentOptions,
  firstFocusForGoal,
  foodNoGoOptions,
  foodPreferenceOptions,
  genderOptions,
  homeOfficeOptions,
  jobStrainOptions,
  languageOptions,
  makeDefaultHealthProfile,
  mentalLoadOptions,
  mindInterestOptions,
  profileInsights,
  sportOptions,
  supplementOptions,
  trainingTimeOptions,
  weekdayOptions,
} from "@/lib/onboardingData";
import type {
  Gender,
  HealthProfile,
  PillarKey,
  ScoreCategory,
  WeekdayKey,
} from "@/lib/types";

const INJURY_OPTIONS = ["Knie", "Schulter", "Rücken", "Sprunggelenk", "Hüfte", "Handgelenk", "Nacken"];
const ALLERGY_OPTIONS = ["Nüsse", "Erdnüsse", "Gluten", "Laktose", "Soja", "Eier", "Fisch", "Schalentiere"];
const INTOLERANCE_OPTIONS = ["Laktose", "Fruktose", "Histamin", "Gluten", "Sorbit"];
const CONDITION_OPTIONS = ["Bluthochdruck", "Diabetes", "Schilddrüse", "Asthma", "Migräne", "PCOS"];

const STEP_TITLES = [
  "Willkommen",
  "Basisdaten",
  "Ziele",
  "Plan wählen",
  "Körper",
  "Aktivität",
  "Ernährung",
  "Training",
  "Schlaf",
  "Mind",
  "Tagesrhythmus",
  "Datenquellen",
  "Datenschutz",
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

type Phase = "intro" | "steps" | "generating" | "summary";

function toggleIn<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

export default function OnboardingScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { getToken } = useAuth();
  const {
    consents,
    sources,
    toggleConsent,
    toggleSource,
    completeOnboarding,
    hydrated,
    onboarded,
    setSelectedTier,
    setDemoMode,
    setDemoExpiresAt,
  } = useFoodLoop();

  const [phase, setPhase] = useState<Phase>("intro");
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [selectedGoals, setSelectedGoals] = useState<string[]>([
    goalOptions[0].id,
  ]);
  const [draft, setDraft] = useState<HealthProfile>(() =>
    makeDefaultHealthProfile(),
  );
  const [comparePlanOpen, setComparePlanOpen] = useState(false);

  const suggestedTier = useMemo<EntitlementTier>(
    () => suggestTierForGoal(selectedGoals[0] ?? ""),
    [selectedGoals],
  );
  const [selectedPlan, setSelectedPlan] = useState<EntitlementTier>(suggestedTier);

  useEffect(() => {
    track("onboarding_started");
  }, []);

  useEffect(() => {
    if (step === 3) {
      track("onboarding_plan_screen_viewed");
      setSelectedPlan(suggestedTier);
    }
  }, [step, suggestedTier]);

  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = (Platform.OS === "web" ? 24 : insets.bottom) + 16;

  const setBody = (patch: Partial<HealthProfile["body"]>) =>
    setDraft((d) => ({ ...d, body: { ...d.body, ...patch } }));
  const setActivity = (patch: Partial<HealthProfile["activity"]>) =>
    setDraft((d) => ({ ...d, activity: { ...d.activity, ...patch } }));
  const setNutrition = (patch: Partial<HealthProfile["nutrition"]>) =>
    setDraft((d) => ({ ...d, nutrition: { ...d.nutrition, ...patch } }));
  const setTraining = (patch: Partial<HealthProfile["training"]>) =>
    setDraft((d) => ({ ...d, training: { ...d.training, ...patch } }));
  const setRecovery = (patch: Partial<HealthProfile["recovery"]>) =>
    setDraft((d) => ({ ...d, recovery: { ...d.recovery, ...patch } }));
  const setMind = (patch: Partial<HealthProfile["mind"]>) =>
    setDraft((d) => ({ ...d, mind: { ...d.mind, ...patch } }));
  const setWork = (patch: Partial<HealthProfile["work"]>) =>
    setDraft((d) => ({ ...d, work: { ...d.work, ...patch } }));

  const moveGoal = (id: string, dir: -1 | 1) =>
    setSelectedGoals((prev) => {
      const i = prev.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const canProceed = useMemo(() => {
    if (step === 1) return name.trim().length >= 2;
    if (step === 2) return selectedGoals.length >= 1;
    return true;
  }, [step, name, selectedGoals]);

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

  const skipBody = () => {
    setBody({
      heightCm: null,
      weightKg: null,
      targetWeightKg: null,
      bodyFatPct: null,
      muscleMassKg: null,
      injuries: [],
      allergies: [],
      intolerances: [],
      conditions: [],
      notes: "",
    });
    setStep((s) => s + 1);
  };

  const finish = () => {
    const topGoal = goalOptions.find((g) => g.id === selectedGoals[0]);
    const finalProfile: HealthProfile = {
      ...draft,
      completedAt: new Date().toISOString().slice(0, 10),
      goalPriorities: selectedGoals.map((id, i) => ({ goalId: id, rank: i + 1 })),
    };
    // Always start on Free — paid tiers require real Stripe checkout.
    setSelectedTier("free");
    track("onboarding_plan_confirmed", { tier: selectedPlan });
    completeOnboarding(
      {
        displayName: name.trim(),
        primaryGoal: topGoal?.label ?? goalOptions[0].label,
        trainingLevel: draft.training.level,
        dietaryStyle: draft.nutrition.dietType,
      },
      finalProfile,
    );
    // If the user chose a paid plan, land in the app first and push the
    // membership/checkout screen on top — this keeps a back stack so the
    // user can always return to the app without paying (no dead end).
    if (selectedPlan !== "free") {
      router.replace("/(tabs)");
      router.push("/membership");
    } else {
      router.replace("/(tabs)");
    }
  };

  const handleStartDemo = React.useCallback(() => {
    const topGoal = goalOptions[0];
    const defaultProfile: HealthProfile = {
      ...draft,
      completedAt: new Date().toISOString().slice(0, 10),
      goalPriorities: [{ goalId: topGoal.id, rank: 1 }],
    };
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
    // Initiate server-side demo activation before navigating away.
    // Attaches the Clerk bearer token when the user is already signed in;
    // the call gracefully 401s for non-authenticated users (expected in the
    // standard offline-demo flow). The response carries the authoritative
    // demoExpiresAt which may differ slightly from the locally-computed one.
    void (async () => {
      try {
        const token = await getToken().catch(() => null);
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const r = await fetch("/api/billing/demo", { method: "POST", headers });
        if (r.ok) {
          const data = await r.json() as { demoExpiresAt?: string };
          if (data?.demoExpiresAt) setDemoExpiresAt(new Date(data.demoExpiresAt).toISOString());
        }
      } catch { /* network failure — keep local estimate */ }
    })();
    router.replace("/(tabs)");
  }, [draft, getToken, setDemoMode, setDemoExpiresAt, setSelectedTier, completeOnboarding, router]);

  if (hydrated && onboarded) {
    return <Redirect href="/(tabs)" />;
  }

  if (phase === "intro") {
    return <IntroVideo onDone={() => setPhase("steps")} />;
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
          {step > 0 ? (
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
          ) : null}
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
          {step === 0 && <WelcomeStep onStartDemo={handleStartDemo} />}

          {step === 1 && (
            <StepShell
              title="Erzähl uns von dir"
              subtitle="Diese Basis hilft, deinen Plan persönlich zu machen. Du kannst alles später ändern."
            >
              <Field
                label="Wie sollen wir dich nennen?"
                value={name}
                onChangeText={setName}
                placeholder="Vorname"
                autoFocus
              />
              <Field
                label="E-Mail (optional)"
                value={draft.email ?? ""}
                onChangeText={(t) => setDraft((d) => ({ ...d, email: t }))}
                placeholder="du@beispiel.de"
                keyboardType="default"
              />
              <Field
                label="Geburtsdatum (optional)"
                value={draft.dateOfBirth}
                onChangeText={(t) => setDraft((d) => ({ ...d, dateOfBirth: t }))}
                placeholder="JJJJ-MM-TT"
              />
              <GroupLabel>Geschlecht</GroupLabel>
              <ChipWrap>
                {genderOptions.map((g) => (
                  <Chip
                    key={g.id}
                    label={g.label}
                    active={draft.gender === g.id}
                    onPress={() =>
                      setDraft((d) => ({ ...d, gender: g.id as Gender }))
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Land</GroupLabel>
              <ChipWrap>
                {countryOptions.map((co) => (
                  <Chip
                    key={co}
                    label={co}
                    active={draft.country === co}
                    onPress={() => setDraft((d) => ({ ...d, country: co }))}
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Sprache</GroupLabel>
              <ChipWrap>
                {languageOptions.map((l) => (
                  <Chip
                    key={l}
                    label={l}
                    active={draft.language === l}
                    onPress={() => setDraft((d) => ({ ...d, language: l }))}
                  />
                ))}
              </ChipWrap>
            </StepShell>
          )}

          {step === 2 && (
            <StepShell
              title="Was ist dein Fokus?"
              subtitle="Wähle bis zu drei Ziele und ordne sie nach Priorität. Dein Ziel gewichtet Empfehlungen — der Biological Score bleibt davon unberührt."
            >
              <GroupLabel>Ziele auswählen</GroupLabel>
              <View style={{ gap: 10, marginBottom: 20 }}>
                {goalOptions.map((g) => {
                  const active = selectedGoals.includes(g.id);
                  const full = selectedGoals.length >= 3;
                  return (
                    <ChoiceTile
                      key={g.id}
                      icon={g.icon}
                      label={g.label}
                      detail={g.detail}
                      active={active}
                      onPress={() => {
                        if (!active && full) return;
                        setSelectedGoals((prev) => toggleIn(prev, g.id));
                      }}
                    />
                  );
                })}
              </View>
              {selectedGoals.length > 1 ? (
                <>
                  <GroupLabel>Priorität (1 = wichtigstes)</GroupLabel>
                  <PriorityList
                    items={selectedGoals.map((id) => {
                      const g = goalOptions.find((x) => x.id === id)!;
                      return { id, label: g.label, detail: g.detail };
                    })}
                    onMove={moveGoal}
                  />
                </>
              ) : null}
            </StepShell>
          )}

          {step === 3 && (
            <StepShell
              title="Wähle deinen Plan"
              subtitle="Wähle deinen Einstieg — du kannst jederzeit upgraden oder wechseln."
            >
              <View style={{ gap: 12 }}>
                {(["free", "athlete", "longevity"] as const).map((t) => (
                  <PlanCard
                    key={t}
                    tier={t}
                    selected={selectedPlan === t}
                    recommended={suggestedTier === t}
                    onPress={() => {
                      setSelectedPlan(t);
                      track(
                        t === "free"
                          ? "onboarding_plan_selected_free"
                          : t === "athlete"
                          ? "onboarding_plan_selected_athlete"
                          : "onboarding_plan_selected_longevity",
                      );
                    }}
                  />
                ))}
              </View>
              <Pressable
                onPress={() => {
                  setComparePlanOpen(true);
                  track("compare_features_opened");
                }}
                style={{ alignSelf: "center", paddingVertical: 14, paddingHorizontal: 20 }}
              >
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                  Alle Features vergleichen ↓
                </Text>
              </Pressable>
            </StepShell>
          )}

          {step === 4 && (
            <StepShell
              title="Deine Körperdaten"
              subtitle="Verfeinert Kalorien-, Makro- und Trainingsempfehlungen."
              sensitive
              onSkip={skipBody}
            >
              <Stepper
                label="Größe"
                unit="cm"
                value={draft.body.heightCm ?? 172}
                onChange={(v) => setBody({ heightCm: v })}
                min={120}
                max={220}
              />
              <Stepper
                label="Gewicht"
                unit="kg"
                value={draft.body.weightKg ?? 72}
                onChange={(v) => setBody({ weightKg: v })}
                min={35}
                max={250}
              />
              <Stepper
                label="Zielgewicht"
                unit="kg"
                value={draft.body.targetWeightKg ?? draft.body.weightKg ?? 70}
                onChange={(v) => setBody({ targetWeightKg: v })}
                min={35}
                max={250}
              />
              <Stepper
                label="Körperfett (optional)"
                unit="%"
                value={draft.body.bodyFatPct ?? 22}
                onChange={(v) => setBody({ bodyFatPct: v })}
                min={3}
                max={60}
              />
              <View style={{ height: 6 }} />
              <GroupLabel>Verletzungen</GroupLabel>
              <ChipWrap>
                {INJURY_OPTIONS.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.body.injuries.includes(o)}
                    onPress={() =>
                      setBody({ injuries: toggleIn(draft.body.injuries, o) })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Allergien</GroupLabel>
              <ChipWrap>
                {ALLERGY_OPTIONS.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.body.allergies.includes(o)}
                    onPress={() =>
                      setBody({ allergies: toggleIn(draft.body.allergies, o) })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Unverträglichkeiten</GroupLabel>
              <ChipWrap>
                {INTOLERANCE_OPTIONS.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.body.intolerances.includes(o)}
                    onPress={() =>
                      setBody({
                        intolerances: toggleIn(draft.body.intolerances, o),
                      })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Vorerkrankungen</GroupLabel>
              <ChipWrap>
                {CONDITION_OPTIONS.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.body.conditions.includes(o)}
                    onPress={() =>
                      setBody({ conditions: toggleIn(draft.body.conditions, o) })
                    }
                  />
                ))}
              </ChipWrap>
              <Disclaimer>
                FoodLoop ist kein Medizinprodukt und ersetzt keine ärztliche
                Beratung. Diese Angaben dienen nur zur Personalisierung deiner
                Empfehlungen.
              </Disclaimer>
            </StepShell>
          )}

          {step === 5 && (
            <StepShell
              title="Wie aktiv bist du?"
              subtitle="Dein Alltag bestimmt den Energiebedarf und die Trainingslast."
            >
              <GroupLabel>Aktivitätslevel</GroupLabel>
              <View style={{ gap: 10, marginBottom: 18 }}>
                {activityLevelOptions.map((o) => (
                  <ChoiceTile
                    key={o.id}
                    label={o.label}
                    detail={o.detail}
                    active={draft.activity.level === o.id}
                    onPress={() => setActivity({ level: o.id })}
                  />
                ))}
              </View>
              <GroupLabel>Belastung im Job</GroupLabel>
              <SegmentRow
                options={jobStrainOptions}
                value={draft.activity.jobStrain}
                onChange={(v) => setActivity({ jobStrain: v })}
              />
              <View style={{ height: 18 }} />
              <Stepper
                label="Sporteinheiten / Woche"
                value={draft.activity.sportsPerWeek}
                onChange={(v) => setActivity({ sportsPerWeek: v })}
                min={0}
                max={14}
              />
              <ScaleRow
                label="Wie fit fühlst du dich?"
                value={draft.activity.fitnessSelf}
                onChange={(v) => setActivity({ fitnessSelf: v })}
                lowLabel="Untrainiert"
                highLabel="Topform"
              />
            </StepShell>
          )}

          {step === 6 && (
            <StepShell
              title="Deine Ernährung"
              subtitle="Damit Fuel-Empfehlungen zu deinem Alltag passen."
            >
              <GroupLabel>Ernährungsstil</GroupLabel>
              <ChipWrap>
                {dietTypeOptions.map((d) => (
                  <Chip
                    key={d}
                    label={d}
                    active={draft.nutrition.dietType === d}
                    onPress={() => setNutrition({ dietType: d })}
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <Stepper
                label="Mahlzeiten / Tag"
                value={draft.nutrition.mealsPerDay}
                onChange={(v) => setNutrition({ mealsPerDay: v })}
                min={1}
                max={8}
              />
              <Stepper
                label="Wasserziel"
                unit="l"
                value={draft.nutrition.waterGoalL}
                onChange={(v) => setNutrition({ waterGoalL: v })}
                min={0.5}
                max={6}
                step={0.1}
                decimals={1}
              />
              <Stepper
                label="Koffein / Tag"
                unit="Tassen"
                value={draft.nutrition.caffeinePerDay}
                onChange={(v) => setNutrition({ caffeinePerDay: v })}
                min={0}
                max={10}
              />
              <ToggleRow
                label="Frühstück"
                detail="Isst du morgens regelmäßig?"
                value={draft.nutrition.eatsBreakfast}
                onToggle={(v) => setNutrition({ eatsBreakfast: v })}
              />
              <ToggleRow
                label="Intervallfasten"
                detail="Begrenztes Essensfenster"
                value={draft.nutrition.intermittentFasting}
                onToggle={(v) => setNutrition({ intermittentFasting: v })}
              />
              <GroupLabel>Kochzeit</GroupLabel>
              <SegmentRow
                options={cookingTimeOptions}
                value={draft.nutrition.cookingTime}
                onChange={(v) => setNutrition({ cookingTime: v })}
              />
              <View style={{ height: 18 }} />
              <GroupLabel>Vorlieben</GroupLabel>
              <ChipWrap>
                {foodPreferenceOptions.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.nutrition.preferences.includes(o)}
                    onPress={() =>
                      setNutrition({
                        preferences: toggleIn(draft.nutrition.preferences, o),
                      })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>No-Gos</GroupLabel>
              <ChipWrap>
                {foodNoGoOptions.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.nutrition.noGos.includes(o)}
                    onPress={() =>
                      setNutrition({ noGos: toggleIn(draft.nutrition.noGos, o) })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Supplemente</GroupLabel>
              <ChipWrap>
                {supplementOptions.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.nutrition.supplements.includes(o)}
                    onPress={() =>
                      setNutrition({
                        supplements: toggleIn(draft.nutrition.supplements, o),
                      })
                    }
                  />
                ))}
              </ChipWrap>
            </StepShell>
          )}

          {step === 7 && (
            <StepShell
              title="Dein Training"
              subtitle="Move-Empfehlungen richten sich nach Sportarten, Equipment und Häufigkeit."
            >
              <GroupLabel>Sportarten</GroupLabel>
              <ChipWrap>
                {sportOptions.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.training.sports.includes(o)}
                    onPress={() =>
                      setTraining({ sports: toggleIn(draft.training.sports, o) })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Trainingsniveau</GroupLabel>
              <ChipWrap>
                {trainingLevels.map((t) => (
                  <Chip
                    key={t}
                    label={t}
                    active={draft.training.level === t}
                    onPress={() => setTraining({ level: t })}
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <Stepper
                label="Einheiten / Woche"
                value={draft.training.sessionsPerWeek}
                onChange={(v) => setTraining({ sessionsPerWeek: v })}
                min={0}
                max={14}
              />
              <Stepper
                label="Dauer pro Einheit"
                unit="min"
                value={draft.training.sessionDurationMin}
                onChange={(v) => setTraining({ sessionDurationMin: v })}
                min={10}
                max={180}
                step={5}
              />
              <ToggleRow
                label="Zugang zum Gym"
                value={draft.training.hasGym}
                onToggle={(v) => setTraining({ hasGym: v })}
              />
              <GroupLabel>Equipment zu Hause</GroupLabel>
              <ChipWrap>
                {equipmentOptions.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.training.equipment.includes(o)}
                    onPress={() =>
                      setTraining({
                        equipment: toggleIn(draft.training.equipment, o),
                      })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Bevorzugte Trainingszeit</GroupLabel>
              <SegmentRow
                options={trainingTimeOptions}
                value={draft.training.preferredTime}
                onChange={(v) => setTraining({ preferredTime: v })}
              />
              <View style={{ height: 18 }} />
              <ToggleRow
                label="Aktuell in Reha / Wiederaufbau"
                detail="Wir passen die Belastung behutsam an"
                value={draft.training.rehabActive}
                onToggle={(v) => setTraining({ rehabActive: v })}
              />
            </StepShell>
          )}

          {step === 8 && (
            <StepShell
              title="Schlaf & Erholung"
              subtitle="Recovery ist die Basis deines Biological Scores."
            >
              <Field
                label="Übliche Schlafenszeit"
                value={draft.recovery.bedtime}
                onChangeText={(t) => setRecovery({ bedtime: t })}
                placeholder="23:00"
              />
              <Field
                label="Übliche Aufwachzeit"
                value={draft.recovery.wakeTime}
                onChangeText={(t) => setRecovery({ wakeTime: t })}
                placeholder="06:30"
              />
              <Stepper
                label="Durchschnittlicher Schlaf"
                unit="h"
                value={draft.recovery.avgSleepHours}
                onChange={(v) => setRecovery({ avgSleepHours: v })}
                min={3}
                max={12}
                step={0.5}
                decimals={1}
              />
              <ScaleRow
                label="Schlafqualität"
                value={draft.recovery.sleepQuality}
                onChange={(v) => setRecovery({ sleepQuality: v })}
                lowLabel="Schlecht"
                highLabel="Erholsam"
              />
              <ScaleRow
                label="Gefühl am Morgen"
                value={draft.recovery.morningFeeling}
                onChange={(v) => setRecovery({ morningFeeling: v })}
                lowLabel="Erschöpft"
                highLabel="Frisch"
              />
              <ToggleRow
                label="Einschlafprobleme"
                value={draft.recovery.troubleFallingAsleep}
                onToggle={(v) => setRecovery({ troubleFallingAsleep: v })}
              />
              <ToggleRow
                label="Nächtliches Aufwachen"
                value={draft.recovery.nightWaking}
                onToggle={(v) => setRecovery({ nightWaking: v })}
              />
              <ToggleRow
                label="Koffein nach 14 Uhr"
                value={draft.recovery.caffeineAfter14}
                onToggle={(v) => setRecovery({ caffeineAfter14: v })}
              />
              <GroupLabel>Alkohol am Abend</GroupLabel>
              <SegmentRow
                options={alcoholOptions}
                value={draft.recovery.alcoholEvening}
                onChange={(v) => setRecovery({ alcoholEvening: v })}
              />
            </StepShell>
          )}

          {step === 9 && (
            <StepShell
              title="Kopf & Stimmung"
              subtitle="Damit der Coach im richtigen Ton mit dir spricht."
            >
              <ScaleRow
                label="Stresslevel"
                value={draft.mind.stressLevel}
                onChange={(v) => setMind({ stressLevel: v })}
                lowLabel="Entspannt"
                highLabel="Hoch"
              />
              <ScaleRow
                label="Fokus"
                value={draft.mind.focusLevel}
                onChange={(v) => setMind({ focusLevel: v })}
                lowLabel="Zerstreut"
                highLabel="Klar"
              />
              <ScaleRow
                label="Energie"
                value={draft.mind.energyLevel}
                onChange={(v) => setMind({ energyLevel: v })}
                lowLabel="Müde"
                highLabel="Voller Energie"
              />
              <ScaleRow
                label="Stimmung"
                value={draft.mind.mood}
                onChange={(v) => setMind({ mood: v })}
                lowLabel="Gedrückt"
                highLabel="Gut"
              />
              <GroupLabel>Mentale Belastung</GroupLabel>
              <SegmentRow
                options={mentalLoadOptions}
                value={draft.mind.mentalLoad}
                onChange={(v) => setMind({ mentalLoad: v })}
              />
              <View style={{ height: 18 }} />
              <GroupLabel>Interessen</GroupLabel>
              <ChipWrap>
                {mindInterestOptions.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    active={draft.mind.interests.includes(o)}
                    onPress={() =>
                      setMind({ interests: toggleIn(draft.mind.interests, o) })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 18 }} />
              <GroupLabel>Coaching-Stil</GroupLabel>
              <View style={{ gap: 10 }}>
                {coachingStyleOptions.map((o) => (
                  <ChoiceTile
                    key={o.id}
                    label={o.label}
                    detail={o.detail}
                    active={draft.mind.coachingStyle === o.id}
                    onPress={() => setMind({ coachingStyle: o.id })}
                  />
                ))}
              </View>
            </StepShell>
          )}

          {step === 10 && (
            <StepShell
              title="Dein Tagesrhythmus"
              subtitle="So legt der Coach Trainings-, Essens- und Fokusfenster passend an."
            >
              <GroupLabel>Arbeitstage</GroupLabel>
              <ChipWrap>
                {weekdayOptions.map((d) => (
                  <Chip
                    key={d.id}
                    label={d.label}
                    active={draft.work.workDays.includes(d.id)}
                    onPress={() =>
                      setWork({
                        workDays: toggleIn(draft.work.workDays, d.id) as WeekdayKey[],
                      })
                    }
                  />
                ))}
              </ChipWrap>
              <View style={{ height: 16 }} />
              <Field
                label="Arbeitsbeginn"
                value={draft.work.workStart}
                onChangeText={(t) => setWork({ workStart: t })}
                placeholder="09:00"
              />
              <Field
                label="Arbeitsende"
                value={draft.work.workEnd}
                onChangeText={(t) => setWork({ workEnd: t })}
                placeholder="18:00"
              />
              <GroupLabel>Homeoffice</GroupLabel>
              <SegmentRow
                options={homeOfficeOptions}
                value={draft.work.homeOffice}
                onChange={(v) => setWork({ homeOffice: v })}
              />
              <View style={{ height: 16 }} />
              <ToggleRow
                label="Schichtarbeit"
                value={draft.work.shiftWork}
                onToggle={(v) => setWork({ shiftWork: v })}
              />
              <ToggleRow
                label="Wochenende anders"
                detail="Anderer Rhythmus am Wochenende"
                value={draft.work.weekendDiffers}
                onToggle={(v) => setWork({ weekendDiffers: v })}
              />
            </StepShell>
          )}

          {step === 11 && (
            <StepShell
              title="Verbinde deine Daten"
              subtitle="Je mehr Quellen, desto höher die Konfidenz deines Scores. Du kannst alles später ändern."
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

          {step === 12 && (
            <StepShell
              title="Du besitzt deine Daten"
              subtitle="Granulare Einwilligung pro Zweck. Standardmäßig teilen wir nichts mit Partnern."
            >
              <View style={{ gap: 12 }}>
                {consents.map((block) => (
                  <ToggleRow
                    key={block.id}
                    label={block.title}
                    detail={block.purpose}
                    value={block.enabled}
                    onToggle={() => toggleConsent(block.id)}
                  />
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

      <FeatureCompareModal
        visible={comparePlanOpen}
        onClose={() => setComparePlanOpen(false)}
      />
    </View>
  );
}

function IntroVideo({ onDone }: { onDone: () => void }) {
  const videoRef = useRef<ExpoVideo>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const stopSound = async () => {
    try {
      const s = soundRef.current;
      if (s) {
        await s.stopAsync();
        await s.unloadAsync();
        soundRef.current = null;
      }
    } catch {
      // silent no-op
    }
  };

  const handleDone = async () => {
    await stopSound();
    onDone();
  };

  useEffect(() => {
    if (reducedMotion) return;

    let mounted = true;
    (async () => {
      try {
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: false });
        const { sound } = await Audio.Sound.createAsync(
          require("../assets/audio/intro_chime.mp3"),
          { shouldPlay: true, volume: 0.75 },
        );
        if (!mounted) {
          await sound.unloadAsync();
          return;
        }
        soundRef.current = sound;
      } catch {
        // silent no-op — web or permission error
      }
    })();

    return () => {
      mounted = false;
      stopSound();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ExpoVideo
        ref={videoRef}
        source={require("../assets/videos/foodloop_intro.mp4")}
        style={{ flex: 1 }}
        resizeMode={ResizeMode.COVER}
        shouldPlay
        isLooping={false}
        useNativeControls={false}
        onPlaybackStatusUpdate={(status) => {
          if (status.isLoaded && status.didJustFinish) {
            handleDone();
          }
        }}
        onError={() => handleDone()}
      />
      <Pressable
        onPress={handleDone}
        hitSlop={12}
        style={{
          position: "absolute",
          top: insets.top + 16,
          right: 20,
          paddingVertical: 8,
          paddingHorizontal: 18,
          backgroundColor: "rgba(255,255,255,0.18)",
          borderRadius: 20,
          borderWidth: 1,
          borderColor: "rgba(255,255,255,0.25)",
        }}
      >
        <Text
          style={{
            fontFamily: "Inter_500Medium",
            fontSize: 14,
            color: "#fff",
            letterSpacing: 0.1,
          }}
        >
          Überspringen
        </Text>
      </Pressable>
    </View>
  );
}

function WelcomeStep({ onStartDemo }: { onStartDemo?: () => void }) {
  const c = useColors();
  const pillars = [
    { icon: "moon", label: "Recover", detail: "Schlaf & Erholung" },
    { icon: "activity", label: "Move", detail: "Bewegung & Kraft" },
    { icon: "coffee", label: "Fuel", detail: "Ernährung & Energie" },
    { icon: "wind", label: "Mind", detail: "Fokus & Stress" },
  ];
  return (
    <View>
      <LogoMark size={56} color={c.ink} />
      <Text
        style={{
          fontFamily: "Inter_700Bold",
          fontSize: 30,
          color: c.ink,
          letterSpacing: -0.8,
          marginTop: 18,
          lineHeight: 36,
        }}
      >
        Willkommen bei{"\n"}FoodLoop.
      </Text>
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 15,
          color: c.secondary,
          marginTop: 10,
          lineHeight: 22,
        }}
      >
        In wenigen Minuten erstellen wir dein persönliches AI-Health-Profil. Aus
        deinen Angaben entsteht ein erster Biological Score und ein Plan für
        heute.
      </Text>
      <View style={{ gap: 10, marginTop: 24 }}>
        {pillars.map((p) => (
          <View
            key={p.label}
            style={[
              styles.pillarRow,
              { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
            ]}
          >
            <View style={[styles.pillarIcon, { backgroundColor: c.backgroundAlt }]}>
              <Feather name={p.icon as any} size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                {p.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                {p.detail}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {onStartDemo ? (
        <Pressable
          onPress={onStartDemo}
          accessibilityRole="button"
          accessibilityLabel="FoodLoop 30 Tage kostenlos als Demo testen"
          style={({ pressed }) => ({
            marginTop: 28,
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
      ) : null}
    </View>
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

const STEP_MS = 900;
const TOTAL_MS = GEN_STEPS.length * STEP_MS + 400;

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
  const focus = firstFocusForGoal(goalPriorities);
  const insights = useMemo(
    () => profileInsights({ ...profile, goalPriorities }),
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
              {name.trim() ? `${name.trim()}, dein Profil ist bereit` : "Dein Profil ist bereit"}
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
              {focus}
            </Text>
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

        {rec ? (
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
                {rec.title}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.75), marginTop: 6, lineHeight: 19 }}>
                {rec.reason}
              </Text>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: "#fff", marginTop: 10 }}>
                → {rec.action}
              </Text>
            </View>
          </EntryView>
        ) : null}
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
