import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, Stack, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { PrimaryButton, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { track } from "@/lib/analytics";
import {
  dietaryStyles,
  goalOptions,
  trainingLevels,
} from "@/lib/demoData";

const STEPS = ["Ziel", "Datenquellen", "Privatsphäre", "Baseline"];

export default function OnboardingScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    consents,
    sources,
    toggleConsent,
    toggleSource,
    completeOnboarding,
    hydrated,
    onboarded,
  } = useFoodLoop();

  useEffect(() => {
    track("onboarding_started");
  }, []);

  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<string>(goalOptions[0].label);
  const [level, setLevel] = useState<string>(trainingLevels[1]);
  const [diet, setDiet] = useState<string>(dietaryStyles[0]);

  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = (Platform.OS === "web" ? 24 : insets.bottom) + 16;

  const last = step === STEPS.length - 1;

  const next = () => {
    if (last) {
      completeOnboarding({
        primaryGoal: goal,
        trainingLevel: level,
        dietaryStyle: diet,
      });
      router.replace("/(tabs)");
      return;
    }
    setStep((s) => s + 1);
  };

  if (hydrated && onboarded) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingTop: topPad + 8, paddingHorizontal: 20 }}>
        {/* Brand + progress */}
        <View style={styles.brandRow}>
          <LogoMark size={30} color={c.ink} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, letterSpacing: -0.3 }}>
            FoodLoop
          </Text>
          {step > 0 ? (
            <Pressable onPress={() => setStep((s) => s - 1)} hitSlop={10} style={{ marginLeft: "auto" }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.tertiary }}>
                Zurück
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.progress}>
          {STEPS.map((_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 999,
                backgroundColor: i <= step ? c.indigo : c.surfaceSunken,
              }}
            />
          ))}
        </View>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary, marginTop: 12 }}>
          Schritt {step + 1} von {STEPS.length} · {STEPS[step]}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20 }}
        showsVerticalScrollIndicator={false}
      >
        {step === 0 && (
          <StepWrap
            title="Was ist dein Hauptziel?"
            subtitle="Dein Ziel gewichtet deine Empfehlungen — der Biological Score bleibt davon unberührt."
          >
            <View style={{ gap: 10 }}>
              {goalOptions.map((g) => {
                const active = goal === g.label;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setGoal(g.label)}
                    style={[
                      styles.choiceRow,
                      {
                        backgroundColor: c.surface,
                        borderColor: active ? c.indigo : c.border,
                        borderWidth: active ? 1.5 : StyleSheet.hairlineWidth,
                        borderRadius: c.radius,
                      },
                    ]}
                  >
                    <View style={[styles.choiceIcon, { backgroundColor: withAlpha(c.indigo, 0.12) }]}>
                      <Feather name={g.icon as any} size={18} color={c.indigo} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        {g.label}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                        {g.detail}
                      </Text>
                    </View>
                    <Feather
                      name={active ? "check-circle" : "circle"}
                      size={20}
                      color={active ? c.indigo : c.tertiary}
                    />
                  </Pressable>
                );
              })}
            </View>
          </StepWrap>
        )}

        {step === 1 && (
          <StepWrap
            title="Verbinde deine Daten"
            subtitle="Je mehr Quellen, desto höher die Konfidenz deines Scores. Du kannst alles später ändern."
          >
            <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
              {sources.map((s, i) => (
                <View
                  key={s.id}
                  style={[
                    styles.sourceRow,
                    i < sources.length - 1 && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
                  ]}
                >
                  <View style={[styles.sourceIcon, { backgroundColor: c.backgroundAlt }]}>
                    <Feather name="activity" size={16} color={c.indigo} />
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
                      { backgroundColor: s.connected ? withAlpha(c.green, 0.12) : c.ink },
                    ]}
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: s.connected ? c.green : "#fff" }}>
                      {s.connected ? "Aktiv" : "Verbinden"}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </StepWrap>
        )}

        {step === 2 && (
          <StepWrap
            title="Du besitzt deine Daten"
            subtitle="Granulare Einwilligung pro Zweck. Standardmäßig teilen wir nichts mit Partnern."
          >
            <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
              {consents.map((block, i) => (
                <View
                  key={block.id}
                  style={[
                    styles.consentRow,
                    i < consents.length - 1 && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                      {block.title}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2, lineHeight: 17 }}>
                      {block.purpose}
                    </Text>
                  </View>
                  <Switch
                    value={block.enabled}
                    onValueChange={() => toggleConsent(block.id)}
                    trackColor={{ false: c.surfaceSunken, true: c.green }}
                    thumbColor="#fff"
                    ios_backgroundColor={c.surfaceSunken}
                  />
                </View>
              ))}
            </View>
          </StepWrap>
        )}

        {step === 3 && (
          <StepWrap
            title="Deine Baseline"
            subtitle="Hilft uns, Empfehlungen und Plan auf dein Niveau abzustimmen."
          >
            <Text style={styles.groupLabel}>Trainingsniveau</Text>
            <View style={styles.chipWrap}>
              {trainingLevels.map((t) => (
                <SelectChip key={t} label={t} active={level === t} onPress={() => setLevel(t)} />
              ))}
            </View>

            <Text style={[styles.groupLabel, { marginTop: 22 }]}>Ernährungsstil</Text>
            <View style={styles.chipWrap}>
              {dietaryStyles.map((d) => (
                <SelectChip key={d} label={d} active={diet === d} onPress={() => setDiet(d)} />
              ))}
            </View>

            <LinearGradient
              colors={[c.surface, c.backgroundAlt]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.summary, { borderColor: c.border, borderRadius: c.radiusLg }]}
            >
              <Feather name="check-circle" size={22} color={c.green} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink, marginTop: 10, textAlign: "center" }}>
                Alles bereit, {goal} anzugehen.
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 4, textAlign: "center", lineHeight: 19 }}>
                Wir berechnen jetzt deinen ersten Biological Score aus deiner 90-Tage-Baseline.
              </Text>
            </LinearGradient>
          </StepWrap>
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: bottomPad }}>
        <PrimaryButton
          label={last ? "Score berechnen" : "Weiter"}
          icon={last ? "zap" : "arrow-right"}
          onPress={next}
        />
      </View>
    </View>
  );
}

function StepWrap({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 26, color: c.ink, letterSpacing: -0.6, marginBottom: 6 }}>
        {title}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.tertiary, marginBottom: 20, lineHeight: 20 }}>
        {subtitle}
      </Text>
      {children}
    </View>
  );
}

function SelectChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.selectChip,
        {
          backgroundColor: active ? c.ink : c.surface,
          borderColor: active ? c.ink : c.border,
        },
      ]}
    >
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: active ? "#fff" : c.secondary }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  logoMark: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  progress: { flexDirection: "row", gap: 6, marginTop: 22 },
  choiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
  },
  choiceIcon: {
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
  consentRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
  groupLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#6E6E73",
    marginBottom: 10,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  selectChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  summary: {
    alignItems: "center",
    padding: 22,
    marginTop: 26,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
