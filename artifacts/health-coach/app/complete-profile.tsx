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
  ScaleRow,
  SegmentRow,
  Stepper,
  ToggleRow,
} from "@/components/onboarding/parts";
import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { trainingLevels } from "@/lib/demoData";
import {
  activityLevelOptions,
  alcoholOptions,
  coachingStyleOptions,
  cookingTimeOptions,
  dietTypeOptions,
  equipmentOptions,
  foodNoGoOptions,
  foodPreferenceOptions,
  homeOfficeOptions,
  jobStrainOptions,
  mentalLoadOptions,
  mindInterestOptions,
  sportOptions,
  supplementOptions,
  trainingTimeOptions,
  weekdayOptions,
} from "@/lib/onboardingData";
import type { HealthProfile, WeekdayKey } from "@/lib/types";

function toggleIn<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

type Section =
  | "membership"
  | "body"
  | "activity"
  | "nutrition"
  | "training"
  | "recovery"
  | "mind"
  | "rhythm"
  | "privacy";

export default function CompleteProfileScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { healthProfile, updateHealthProfile, selectedTier } = useFoodLoop();

  const [draft, setDraft] = useState<HealthProfile>(healthProfile);
  const [open, setOpen] = useState<Section | null>(null);

  const topPad = Platform.OS === "web" ? 24 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom + 16;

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

  function onSave() {
    tapFeedback();
    updateHealthProfile(draft);
    router.back();
  }

  function onCancel() {
    tapFeedback();
    router.back();
  }

  const toggle = (s: Section) => setOpen((prev) => (prev === s ? null : s));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingTop: topPad + 8,
          paddingHorizontal: 20,
          paddingBottom: 12,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Pressable onPress={onCancel} hitSlop={10}>
          <Feather name="x" size={22} color={c.ink} />
        </Pressable>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 18,
            color: c.ink,
            marginLeft: 14,
          }}
        >
          Profil vervollständigen
        </Text>
        <Pressable onPress={onSave} hitSlop={10} style={{ marginLeft: "auto" }}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
            Speichern
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottomPad }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.tertiary,
            marginBottom: 18,
            lineHeight: 19,
          }}
        >
          Diese Angaben sind optional. Je mehr du ausfüllst, desto präziser
          werden Score und Empfehlungen — du kannst jederzeit zurückkommen.
        </Text>

        <SectionCard
          icon="star"
          title="Mitgliedschaft"
          detail={`Aktueller Plan: ${selectedTier === "free" ? "Free" : selectedTier}`}
          onPress={() => {
            tapFeedback();
            router.push("/membership");
          }}
        />

        <SectionCard
          icon="user"
          title="Körperdaten"
          detail="Größe, Gewicht, Allergien, Vorerkrankungen"
          expanded={open === "body"}
          onPress={() => toggle("body")}
        />
        {open === "body" && (
          <View style={styles.panelBody}>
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
              max={200}
              step={0.5}
              decimals={1}
            />
            <Stepper
              label="Zielgewicht"
              unit="kg"
              value={draft.body.targetWeightKg ?? draft.body.weightKg ?? 72}
              onChange={(v) => setBody({ targetWeightKg: v })}
              min={35}
              max={200}
              step={0.5}
              decimals={1}
            />
            <Field
              label="Allergien (kommagetrennt)"
              value={draft.body.allergies.join(", ")}
              onChangeText={(t) =>
                setBody({ allergies: t.split(",").map((x) => x.trim()).filter(Boolean) })
              }
              placeholder="z.B. Nüsse, Pollen"
            />
            <Field
              label="Unverträglichkeiten (kommagetrennt)"
              value={draft.body.intolerances.join(", ")}
              onChangeText={(t) =>
                setBody({ intolerances: t.split(",").map((x) => x.trim()).filter(Boolean) })
              }
              placeholder="z.B. Laktose"
            />
            <Field
              label="Chronische Erkrankungen (kommagetrennt)"
              value={draft.body.conditions.join(", ")}
              onChangeText={(t) =>
                setBody({ conditions: t.split(",").map((x) => x.trim()).filter(Boolean) })
              }
              placeholder="optional"
            />
          </View>
        )}

        <SectionCard
          icon="activity"
          title="Aktivität"
          detail="Alltagslevel & Job-Belastung"
          expanded={open === "activity"}
          onPress={() => toggle("activity")}
        />
        {open === "activity" && (
          <View style={styles.panelBody}>
            <GroupLabel>Aktivitätslevel im Alltag</GroupLabel>
            <View style={{ gap: 10, marginBottom: 16 }}>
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
            <GroupLabel>Job-Belastung</GroupLabel>
            <SegmentRow
              options={jobStrainOptions}
              value={draft.activity.jobStrain}
              onChange={(v) => setActivity({ jobStrain: v })}
            />
            <View style={{ height: 16 }} />
            <Stepper
              label="Sport / Woche"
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
          </View>
        )}

        <SectionCard
          icon="coffee"
          title="Ernährung"
          detail="Stil, Rhythmus, Vorlieben"
          expanded={open === "nutrition"}
          onPress={() => toggle("nutrition")}
        />
        {open === "nutrition" && (
          <View style={styles.panelBody}>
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
                    setNutrition({ preferences: toggleIn(draft.nutrition.preferences, o) })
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
                  onPress={() => setNutrition({ noGos: toggleIn(draft.nutrition.noGos, o) })}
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
                    setNutrition({ supplements: toggleIn(draft.nutrition.supplements, o) })
                  }
                />
              ))}
            </ChipWrap>
          </View>
        )}

        <SectionCard
          icon="zap"
          title="Training"
          detail="Sportarten, Level, Equipment"
          expanded={open === "training"}
          onPress={() => toggle("training")}
        />
        {open === "training" && (
          <View style={styles.panelBody}>
            <GroupLabel>Sportarten</GroupLabel>
            <ChipWrap>
              {sportOptions.map((o) => (
                <Chip
                  key={o}
                  label={o}
                  active={draft.training.sports.includes(o)}
                  onPress={() => setTraining({ sports: toggleIn(draft.training.sports, o) })}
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
                    setTraining({ equipment: toggleIn(draft.training.equipment, o) })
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
          </View>
        )}

        <SectionCard
          icon="moon"
          title="Schlaf & Erholung"
          detail="Zeiten, Qualität, Gewohnheiten"
          expanded={open === "recovery"}
          onPress={() => toggle("recovery")}
        />
        {open === "recovery" && (
          <View style={styles.panelBody}>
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
          </View>
        )}

        <SectionCard
          icon="wind"
          title="Kopf & Stimmung"
          detail="Stress, Fokus, Coaching-Stil"
          expanded={open === "mind"}
          onPress={() => toggle("mind")}
        />
        {open === "mind" && (
          <View style={styles.panelBody}>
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
                  onPress={() => setMind({ interests: toggleIn(draft.mind.interests, o) })}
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
          </View>
        )}

        <SectionCard
          icon="calendar"
          title="Tagesrhythmus"
          detail="Arbeitszeiten & Homeoffice"
          expanded={open === "rhythm"}
          onPress={() => toggle("rhythm")}
        />
        {open === "rhythm" && (
          <View style={styles.panelBody}>
            <GroupLabel>Arbeitstage</GroupLabel>
            <ChipWrap>
              {weekdayOptions.map((d) => (
                <Chip
                  key={d.id}
                  label={d.label}
                  active={draft.work.workDays.includes(d.id)}
                  onPress={() =>
                    setWork({ workDays: toggleIn(draft.work.workDays, d.id) as WeekdayKey[] })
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
          </View>
        )}

        <SectionCard
          icon="lock"
          title="Datenschutz"
          detail="Einwilligungen pro Zweck verwalten"
          onPress={() => {
            tapFeedback();
            router.push("/(tabs)/profile");
          }}
        />
      </ScrollView>
    </View>
  );
}

function SectionCard({
  icon,
  title,
  detail,
  expanded,
  onPress,
}: {
  icon: string;
  title: string;
  detail: string;
  expanded?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
      ]}
    >
      <View style={[styles.cardIcon, { backgroundColor: c.backgroundAlt }]}>
        <Feather name={icon as any} size={18} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          {title}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
          {detail}
        </Text>
      </View>
      <Feather
        name={expanded !== undefined ? (expanded ? "chevron-up" : "chevron-down") : "chevron-right"}
        size={18}
        color={c.tertiary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  panelBody: {
    marginTop: -2,
    marginBottom: 14,
    paddingHorizontal: 2,
  },
});
