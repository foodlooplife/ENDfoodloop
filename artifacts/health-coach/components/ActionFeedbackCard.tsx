// FoodLoop Action-Card feedback surface (Kap. 12 outcome-feedback loop).
//
// Renders one server recommendation ("Action Card") together with the
// structured feedback the API supports per /recommendations/:id/feedback:
//   • adherence   — Erledigt / Übersprungen / Nicht geschafft
//   • subjective  — Besser / Gleich / Schlechter
//   • safety      — Abgebrochen / Warnsignal  (+ kurze Notiz, urgent surfaced)
//   • outcome     — read-only "das hat geholfen / hat nicht geholfen" signal,
//                   shown once the deterministic outcome_delta has landed.
//
// Feedback only round-trips when the user is signed in (server source): demo
// recommendation ids have no DB row, so the controls are shown but tapping asks
// the user to sign in instead of firing a 404. Strictly monochrome — urgency is
// conveyed by a solid inky banner, never colour. Reduced-motion safe (no
// animations here beyond the shared tapFeedback haptic).

import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import {
  AdherenceStatus,
  SafetyStatus,
  SubjectiveEffect,
  getGetOutcomeFeedbackQueryKey,
  useGetOutcomeFeedback,
  useSubmitOutcomeFeedback,
  type SubmitOutcomeFeedbackInput,
} from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";
import { showToast } from "./StatusToast";
import { shadow, tapFeedback, withAlpha } from "./ui";

type FeatherName = React.ComponentProps<typeof Feather>["name"];

const ADHERENCE_OPTIONS: { value: AdherenceStatus; label: string; icon: FeatherName }[] = [
  { value: AdherenceStatus.done, label: "Erledigt", icon: "check" },
  { value: AdherenceStatus.skipped, label: "Übersprungen", icon: "skip-forward" },
  { value: AdherenceStatus.not_done, label: "Nicht geschafft", icon: "x" },
];

const SUBJECTIVE_OPTIONS: { value: SubjectiveEffect; label: string; icon: FeatherName }[] = [
  { value: SubjectiveEffect.better, label: "Besser", icon: "trending-up" },
  { value: SubjectiveEffect.same, label: "Gleich", icon: "minus" },
  { value: SubjectiveEffect.worse, label: "Schlechter", icon: "trending-down" },
];

const SAFETY_OPTIONS: { value: SafetyStatus; label: string; icon: FeatherName }[] = [
  { value: SafetyStatus.aborted, label: "Abgebrochen", icon: "slash" },
  { value: SafetyStatus.red_flag, label: "Warnsignal", icon: "alert-triangle" },
];

function safetyLabel(status: SafetyStatus): string {
  return SAFETY_OPTIONS.find((o) => o.value === status)?.label ?? "Gemeldet";
}

export function ActionFeedbackCard({
  id,
  title,
  reason,
  enabled,
}: {
  id: string;
  title: string;
  reason: string;
  /** True when signed-in (server source) so feedback has a real DB row. */
  enabled: boolean;
}) {
  const c = useColors();
  const qc = useQueryClient();

  const feedbackQ = useGetOutcomeFeedback(id, {
    query: { enabled, queryKey: getGetOutcomeFeedbackQueryKey(id) },
  });
  const submit = useSubmitOutcomeFeedback();

  const fb = feedbackQ.data;
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [note, setNote] = useState("");

  const send = (data: SubmitOutcomeFeedbackInput, successMsg: string, icon: FeatherName) => {
    if (!enabled) {
      showToast({ message: "Melde dich an, um Feedback zu geben.", icon: "log-in" });
      return;
    }
    if (submit.isPending) return; // guard against rapid double-taps
    submit.mutate(
      { id, data },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getGetOutcomeFeedbackQueryKey(id) });
          showToast({ message: successMsg, icon });
        },
        onError: () => {
          showToast({ message: "Feedback konnte nicht gespeichert werden.", icon: "alert-circle" });
        },
      },
    );
  };

  const submitSafety = (status: SafetyStatus) => {
    const trimmed = note.trim();
    send(
      { safetyStatus: status, ...(trimmed ? { safetyNote: trimmed } : {}) },
      "Sicherheitsbedenken gemeldet.",
      "shield",
    );
    setSafetyOpen(false);
  };

  // Outcome-delta signal: only once the deterministic delta has landed (day t+1).
  const delta = fb?.outcomeDelta ?? null;
  const outcome =
    delta == null
      ? null
      : delta > 0.5
        ? { label: "Das hat geholfen", icon: "trending-up" as FeatherName }
        : delta < -0.5
          ? { label: "Hat (noch) nicht geholfen", icon: "trending-down" as FeatherName }
          : { label: "Kaum messbare Veränderung", icon: "minus" as FeatherName };

  return (
    <View
      style={[
        styles.card,
        shadow.sm,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
      ]}
    >
      {/* Urgent surfacing when a safety concern is on record. */}
      {fb?.safetyStatus ? (
        <View style={[styles.safetyBanner, { backgroundColor: c.ink }]}>
          <Feather name="alert-triangle" size={14} color={c.primaryForeground} />
          <Text style={[styles.safetyBannerText, { color: c.primaryForeground }]}>
            Sicherheitsbedenken gemeldet · {safetyLabel(fb.safetyStatus)}
          </Text>
        </View>
      ) : null}

      <Text style={[styles.title, { color: c.ink }]}>{title}</Text>
      {reason ? (
        <Text style={[styles.reason, { color: c.secondary }]} numberOfLines={3}>
          {reason}
        </Text>
      ) : null}

      {/* Outcome-delta read-only signal. */}
      {outcome ? (
        <View style={[styles.outcome, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
          <Feather name={outcome.icon} size={14} color={c.ink} />
          <Text style={[styles.outcomeText, { color: c.ink }]}>{outcome.label}</Text>
        </View>
      ) : null}

      {/* Adherence. */}
      <Text style={[styles.groupLabel, { color: c.tertiary }]}>UMGESETZT?</Text>
      <View style={styles.chipRow}>
        {ADHERENCE_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            icon={o.icon}
            selected={fb?.adherenceStatus === o.value}
            onPress={() =>
              send({ adherenceStatus: o.value }, "Umsetzung gespeichert.", o.icon)
            }
          />
        ))}
      </View>

      {/* Subjective effect. */}
      <Text style={[styles.groupLabel, { color: c.tertiary }]}>WIE FÜHLST DU DICH?</Text>
      <View style={styles.chipRow}>
        {SUBJECTIVE_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            icon={o.icon}
            selected={fb?.subjectiveEffect === o.value}
            onPress={() =>
              send({ subjectiveEffect: o.value }, "Check-in gespeichert.", o.icon)
            }
          />
        ))}
      </View>

      {/* Safety channel. */}
      {safetyOpen ? (
        <View style={[styles.safetyBox, { borderColor: c.border }]}>
          <Text style={[styles.groupLabel, { color: c.tertiary, marginTop: 0 }]}>
            SICHERHEITSBEDENKEN
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Kurze Notiz (optional)"
            placeholderTextColor={c.tertiary}
            style={[
              styles.noteInput,
              { color: c.ink, borderColor: c.border, backgroundColor: c.surfaceSunken },
            ]}
            multiline
            maxLength={280}
          />
          <View style={styles.chipRow}>
            {SAFETY_OPTIONS.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                icon={o.icon}
                selected={fb?.safetyStatus === o.value}
                onPress={() => submitSafety(o.value)}
              />
            ))}
          </View>
          <Pressable
            onPress={() => {
              setSafetyOpen(false);
              setNote("");
            }}
            onPressIn={tapFeedback}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Abbrechen"
          >
            <Text style={[styles.cancel, { color: c.tertiary }]}>Abbrechen</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={() => {
            if (!enabled) {
              showToast({ message: "Melde dich an, um Feedback zu geben.", icon: "log-in" });
              return;
            }
            setSafetyOpen(true);
          }}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            styles.safetyTrigger,
            { borderColor: c.border },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Sicherheitsbedenken melden"
        >
          <Feather name="alert-triangle" size={14} color={c.secondary} />
          <Text style={[styles.safetyTriggerText, { color: c.secondary }]}>
            Sicherheitsbedenken melden
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function Chip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: FeatherName;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? c.ink : c.surface,
          borderColor: selected ? c.ink : c.border,
        },
        pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
    >
      <Feather
        name={icon}
        size={13}
        color={selected ? c.primaryForeground : c.secondary}
      />
      <Text
        style={[
          styles.chipText,
          { color: selected ? c.primaryForeground : c.secondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  safetyBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    marginBottom: 10,
  },
  safetyBannerText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
    flex: 1,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
  reason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },
  outcome: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
  },
  outcomeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
  },
  groupLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10.5,
    letterSpacing: 1.2,
    marginTop: 16,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
  },
  safetyTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  safetyTriggerText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
  },
  safetyBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  noteInput: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    minHeight: 56,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    marginBottom: 10,
    textAlignVertical: "top",
  },
  cancel: {
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    marginTop: 10,
    alignSelf: "center",
  },
});
