import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  Chip,
  ChipWrap,
  ChoiceTile,
  Field,
  GroupLabel,
  SegmentRow,
  Stepper,
} from "@/components/onboarding/parts";
import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { goalOptions, trainingLevels } from "@/lib/demoData";
import { dietTypeOptions, genderOptions } from "@/lib/onboardingData";
import type { Gender } from "@/lib/types";

const TRAINING_LEVEL_OPTIONS = trainingLevels.map((l) => ({ id: l, label: l }));

export default function ProfileEditScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile, healthProfile, updateProfile, updateHealthProfile } = useFoodLoop();

  // UserProfile fields
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [city, setCity] = useState(profile.city);
  const [primaryGoal, setPrimaryGoal] = useState(profile.primaryGoal);
  const [trainingLevel, setTrainingLevel] = useState(profile.trainingLevel);
  const [dietaryStyle, setDietaryStyle] = useState(profile.dietaryStyle);

  // HealthProfile fields
  const [dateOfBirth, setDateOfBirth] = useState(healthProfile.dateOfBirth);
  const [gender, setGender] = useState<Gender>(healthProfile.gender);
  const [heightCm, setHeightCm] = useState<number>(
    healthProfile.body.heightCm ?? 172,
  );
  const [weightKg, setWeightKg] = useState<number>(
    healthProfile.body.weightKg ?? 72,
  );
  const [heightSet, setHeightSet] = useState(healthProfile.body.heightCm !== null);
  const [weightSet, setWeightSet] = useState(healthProfile.body.weightKg !== null);

  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom + 16;

  const canSave = displayName.trim().length >= 1;

  function onSave() {
    if (!canSave) return;
    tapFeedback();
    updateProfile({
      displayName: displayName.trim(),
      city: city.trim(),
      primaryGoal,
      trainingLevel,
      dietaryStyle,
    });
    updateHealthProfile({
      ...healthProfile,
      dateOfBirth: dateOfBirth.trim(),
      gender,
      body: {
        ...healthProfile.body,
        heightCm: heightSet ? heightCm : null,
        weightKg: weightSet ? weightKg : null,
      },
    });
    router.back();
  }

  function onCancel() {
    tapFeedback();
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {/* Custom header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad + 8,
            borderBottomColor: c.border,
            backgroundColor: c.background,
          },
        ]}
      >
        <Pressable onPress={onCancel} hitSlop={10} style={styles.headerBtn}>
          <Text
            style={{
              fontFamily: "Inter_500Medium",
              fontSize: 16,
              color: c.secondary,
            }}
          >
            Abbrechen
          </Text>
        </Pressable>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 17,
            color: c.ink,
            letterSpacing: -0.3,
          }}
        >
          Profil bearbeiten
        </Text>
        <Pressable
          onPress={onSave}
          hitSlop={10}
          disabled={!canSave}
          style={styles.headerBtn}
        >
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 16,
              color: canSave ? c.ink : c.tertiary,
            }}
          >
            Speichern
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: bottomPad + 40,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Section: Persönlich */}
        <SectionHeader icon="user" title="Persönlich" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Field
            label="Name"
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Dein Name"
          />
          <Field
            label="Stadt"
            value={city}
            onChangeText={setCity}
            placeholder="z. B. München"
          />
          <Field
            label="Geburtstag"
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
            placeholder="JJJJ-MM-TT"
          />
          <GroupLabel>Geschlecht</GroupLabel>
          <ChipWrap>
            {genderOptions.map((g) => (
              <Chip
                key={g.id}
                label={g.label}
                active={gender === g.id}
                onPress={() => setGender(g.id as Gender)}
              />
            ))}
          </ChipWrap>
        </View>

        {/* Section: Fitness */}
        <SectionHeader icon="target" title="Fitness" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <GroupLabel>Primäres Ziel</GroupLabel>
          <View style={{ gap: 8, marginBottom: 16 }}>
            {goalOptions.map((g) => (
              <ChoiceTile
                key={g.id}
                icon={g.icon}
                label={g.label}
                detail={g.detail}
                active={primaryGoal === g.label}
                onPress={() => setPrimaryGoal(g.label)}
              />
            ))}
          </View>
          <GroupLabel>Trainingslevel</GroupLabel>
          <SegmentRow
            options={TRAINING_LEVEL_OPTIONS}
            value={trainingLevel}
            onChange={setTrainingLevel}
          />
        </View>

        {/* Section: Körper */}
        <SectionHeader icon="activity" title="Körper" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <View style={{ marginBottom: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <GroupLabel>Körpergröße</GroupLabel>
              {!heightSet && (
                <Pressable
                  onPress={() => setHeightSet(true)}
                  hitSlop={8}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                    Eingeben
                  </Text>
                </Pressable>
              )}
            </View>
            {heightSet ? (
              <Stepper
                label="Größe"
                unit="cm"
                value={heightCm}
                onChange={setHeightCm}
                min={120}
                max={220}
              />
            ) : (
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.tertiary, marginBottom: 8 }}>
                Nicht angegeben
              </Text>
            )}
          </View>
          <View style={{ marginTop: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <GroupLabel>Körpergewicht</GroupLabel>
              {!weightSet && (
                <Pressable
                  onPress={() => setWeightSet(true)}
                  hitSlop={8}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                    Eingeben
                  </Text>
                </Pressable>
              )}
            </View>
            {weightSet ? (
              <Stepper
                label="Gewicht"
                unit="kg"
                value={weightKg}
                onChange={setWeightKg}
                min={35}
                max={250}
                step={0.5}
                decimals={1}
              />
            ) : (
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.tertiary, marginBottom: 8 }}>
                Nicht angegeben
              </Text>
            )}
          </View>
        </View>

        {/* Section: Ernährung */}
        <SectionHeader icon="coffee" title="Ernährung" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <GroupLabel>Ernährungsstil</GroupLabel>
          <ChipWrap>
            {dietTypeOptions.map((d) => (
              <Chip
                key={d}
                label={d}
                active={dietaryStyle === d}
                onPress={() => setDietaryStyle(d)}
              />
            ))}
          </ChipWrap>
        </View>

        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 12,
            color: c.tertiary,
            textAlign: "center",
            marginTop: 28,
            lineHeight: 17,
          }}
        >
          Medizinische Felder und Trainingsdetails kannst du im Onboarding anpassen.
        </Text>
      </ScrollView>
    </View>
  );
}

function SectionHeader({
  icon,
  title,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 28, marginBottom: 12 }}>
      <Feather name={icon} size={15} color={c.ink} />
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink, letterSpacing: -0.3 }}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: {
    minWidth: 80,
  },
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
});
