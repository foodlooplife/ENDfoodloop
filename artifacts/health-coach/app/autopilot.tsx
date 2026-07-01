import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import type {
  AutopilotDecision,
  AutopilotProposal,
  AutopilotStatus,
} from "@/lib/autopilot";

const STATUS_LABEL: Record<Exclude<AutopilotStatus, "pending">, string> = {
  confirmed: "Bestätigt",
  rejected: "Abgelehnt",
  adjusted: "Selbst angepasst",
  expired: "Abgelaufen",
};

const STATUS_ICON: Record<
  Exclude<AutopilotStatus, "pending">,
  keyof typeof Feather.glyphMap
> = {
  confirmed: "check",
  rejected: "x",
  adjusted: "edit-2",
  expired: "clock",
};

export default function AutopilotScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    autopilotEnabled,
    autopilotProposals,
    autopilotWeek,
    autopilotDecisions,
    setAutopilotEnabled,
    autopilotImpact,
    autopilotNotifications,
    confirmAutopilotProposal,
    rejectAutopilotProposal,
    adjustAutopilotProposal,
    cancelAutopilotReminder,
    clearAutopilotDecisions,
    today,
    checkin,
  } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  // Pending = proposals with no decision today (and check-in is dropped once the
  // user has actually checked in today, even outside the Autopilot).
  const decidedToday = useMemo(
    () =>
      new Set(
        autopilotDecisions
          .filter((d) => d.date === today.date)
          .map((d) => d.proposalId),
      ),
    [autopilotDecisions, today.date],
  );

  const pending = useMemo(
    () =>
      autopilotProposals.filter((p) => {
        if (decidedToday.has(p.id)) return false;
        if (p.kind === "checkin" && checkin && checkin.date === today.date)
          return false;
        return true;
      }),
    [autopilotProposals, decidedToday, checkin, today.date],
  );

  // Reasoning history — most recent first, newest decisions on top.
  const history = useMemo(
    () => [...autopilotDecisions].sort((a, b) => b.at - a.at),
    [autopilotDecisions],
  );

  const confirm = (p: AutopilotProposal) => {
    tapFeedback();
    confirmAutopilotProposal(p);
    // Reminders (navigate-only) open their linked flow so the user completes it.
    if (p.exec.mode === "navigate") router.push(p.route as never);
  };
  const adjust = (p: AutopilotProposal) => {
    tapFeedback();
    adjustAutopilotProposal(p);
    router.push(p.route as never);
  };
  const reject = (p: AutopilotProposal) => {
    tapFeedback();
    rejectAutopilotProposal(p);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 80,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            style={[styles.backBtn, { borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel="Zurück"
          >
            <Feather name="chevron-left" size={20} color={c.ink} />
          </Pressable>
          <View style={{ flex: 1 }} />
        </View>

        <Text style={[styles.eyebrow, { color: c.secondary }]}>
          FOODLOOP AUTOPILOT
        </Text>
        <Text style={[styles.h1, { color: c.ink }]}>
          Dein Loop, halb{"\n"}automatisiert.
        </Text>
        <Text style={[styles.lede, { color: c.secondary }]}>
          Autopilot plant deine Woche und schlägt täglich konkrete Schritte vor.
          Jeder Vorschlag ist transparent begründet, anpassbar und ablehnbar —{" "}
          <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>
            nichts wird ohne deine Bestätigung ausgeführt.
          </Text>
        </Text>

        {/* Activation hero */}
        <Animated.View entering={FadeInDown.duration(420)}>
          <Card
            style={{
              marginTop: 18,
              backgroundColor: autopilotEnabled ? c.ink : c.surface,
              borderColor: autopilotEnabled ? c.ink : c.border,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View
                style={[
                  styles.heroIcon,
                  {
                    backgroundColor: autopilotEnabled
                      ? withAlpha("#FFFFFF", 0.14)
                      : withAlpha(c.ink, 0.06),
                  },
                ]}
              >
                <Feather
                  name="compass"
                  size={22}
                  color={autopilotEnabled ? "#fff" : c.ink}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 17,
                    color: autopilotEnabled ? "#fff" : c.ink,
                  }}
                >
                  Autopilot {autopilotEnabled ? "aktiv" : "inaktiv"}
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 13,
                    marginTop: 2,
                    color: autopilotEnabled
                      ? withAlpha("#FFFFFF", 0.72)
                      : c.secondary,
                  }}
                >
                  {autopilotEnabled
                    ? "Vorschläge werden täglich generiert"
                    : "Aktiviere, um Wochenplan & Vorschläge zu sehen"}
                </Text>
              </View>
              <Switch
                value={autopilotEnabled}
                onValueChange={(v) => {
                  tapFeedback();
                  setAutopilotEnabled(v);
                }}
                trackColor={{ false: c.g7, true: "#fff" }}
                thumbColor={autopilotEnabled ? c.ink : "#fff"}
                ios_backgroundColor={c.g7}
              />
            </View>
          </Card>
        </Animated.View>

        {!autopilotEnabled ? (
          <Card style={{ marginTop: 14 }}>
            <Text style={[styles.bodyMuted, { color: c.secondary }]}>
              Sobald Autopilot aktiv ist, leitet FoodLoop aus deinem Biological
              Score und deinen Pillars einen Wochenrhythmus und tägliche
              Vorschläge ab — Training, Mahlzeiten, Erholung, Check-in und mehr.
              Du behältst die volle Kontrolle: jeder Schritt läuft erst nach
              deiner Bestätigung über die gewohnten FoodLoop-Wege.
            </Text>
          </Card>
        ) : (
          <>
            {/* Weekly plan */}
            <SectionLabel
              icon="calendar"
              title="Wochenplan"
              subtitle="Deterministischer Rhythmus aus deiner Bereitschaft"
              c={c}
            />
            <Card style={{ padding: 0, overflow: "hidden" }}>
              {autopilotWeek.map((d, i) => (
                <View
                  key={d.offset}
                  style={[
                    styles.weekRow,
                    i < autopilotWeek.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: c.border,
                    },
                    d.offset === 0 && { backgroundColor: withAlpha(c.ink, 0.035) },
                  ]}
                >
                  <View style={{ width: 78 }}>
                    <Text
                      style={{
                        fontFamily: "Inter_600SemiBold",
                        fontSize: 14,
                        color: c.ink,
                      }}
                    >
                      {d.offset === 0 ? "Heute" : d.dayLabel}
                    </Text>
                    {d.offset !== 0 && (
                      <Text
                        style={{
                          fontFamily: "Inter_400Regular",
                          fontSize: 11,
                          color: c.tertiary,
                          marginTop: 1,
                        }}
                      >
                        {d.dateLabel.split(", ")[1] ?? d.dateLabel}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: "Inter_600SemiBold",
                        fontSize: 14,
                        color: c.ink,
                      }}
                    >
                      {d.focus}
                    </Text>
                    <Text
                      style={{
                        fontFamily: "Inter_400Regular",
                        fontSize: 12,
                        color: c.secondary,
                        marginTop: 2,
                      }}
                    >
                      {d.reason}
                    </Text>
                  </View>
                  <LoadDot load={d.load} c={c} />
                </View>
              ))}
            </Card>

            {/* Score impact row */}
            {autopilotImpact.hasData && (
              <Card style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: withAlpha(c.ink, 0.06),
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Feather name="trending-up" size={17} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                    Diese Woche:{" "}
                    {autopilotImpact.deltaPts >= 0 ? "+" : ""}
                    {autopilotImpact.deltaPts} Punkte durch Autopilot
                  </Text>
                  <Text
                    style={{
                      fontFamily: "Inter_400Regular",
                      fontSize: 12,
                      color: c.secondary,
                      marginTop: 2,
                    }}
                  >
                    Ø-Score an Autopilot-Tagen vs. anderen Tagen
                  </Text>
                </View>
              </Card>
            )}

            {/* Pending suggestions */}
            <SectionLabel
              icon="zap"
              title="Vorschläge heute"
              subtitle={
                pending.length > 0
                  ? `${pending.length} ${pending.length === 1 ? "offener Vorschlag" : "offene Vorschläge"}`
                  : "Alles bearbeitet"
              }
              c={c}
            />
            {pending.length === 0 ? (
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Feather name="check-circle" size={20} color={c.ink} />
                  <Text style={[styles.bodyMuted, { color: c.secondary, flex: 1 }]}>
                    Du hast alle Vorschläge für heute bearbeitet. Neue erscheinen
                    morgen — oder wenn sich dein Score bewegt.
                  </Text>
                </View>
              </Card>
            ) : (
              pending.map((p, i) => (
                <Animated.View
                  key={p.id}
                  entering={FadeInDown.delay(i * 50).duration(380)}
                >
                  <ProposalCard
                    proposal={p}
                    c={c}
                    onConfirm={() => confirm(p)}
                    onAdjust={() => adjust(p)}
                    onReject={() => reject(p)}
                  />
                </Animated.View>
              ))
            )}

            {/* Reasoning history */}
            {history.length > 0 && (
              <>
                <SectionLabel
                  icon="clock"
                  title="Entscheidungs-Verlauf"
                  subtitle="Was du bestätigt, angepasst oder abgelehnt hast"
                  c={c}
                />
                <Card style={{ padding: 0, overflow: "hidden" }}>
                  {history.map((d, i) => (
                    <HistoryRow
                      key={d.id}
                      decision={d}
                      c={c}
                      last={i === history.length - 1}
                      hasReminder={Boolean(autopilotNotifications[d.proposalId])}
                      onCancelReminder={
                        autopilotNotifications[d.proposalId]
                          ? () => cancelAutopilotReminder(d.proposalId)
                          : undefined
                      }
                    />
                  ))}
                </Card>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    clearAutopilotDecisions();
                  }}
                  style={{ alignSelf: "center", marginTop: 14, padding: 8 }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter_500Medium",
                      fontSize: 13,
                      color: c.secondary,
                    }}
                  >
                    Verlauf zurücksetzen
                  </Text>
                </Pressable>
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------- subcomponents
type C = ReturnType<typeof useColors>;

function SectionLabel({
  icon,
  title,
  subtitle,
  c,
}: {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  subtitle: string;
  c: C;
}) {
  return (
    <View style={{ marginTop: 26, marginBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Feather name={icon} size={15} color={c.secondary} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 18, color: c.ink }}>
          {title}
        </Text>
      </View>
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 13,
          color: c.secondary,
          marginTop: 3,
        }}
      >
        {subtitle}
      </Text>
    </View>
  );
}

function LoadDot({ load, c }: { load: "reduce" | "maintain" | "build"; c: C }) {
  const map = {
    reduce: { fill: c.g7, label: "Erholung" },
    maintain: { fill: c.g5, label: "Moderat" },
    build: { fill: c.ink, label: "Last" },
  } as const;
  const m = map[load];
  return (
    <View style={{ alignItems: "center", gap: 4, width: 56 }}>
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 6,
          backgroundColor: m.fill,
          borderWidth: load === "reduce" ? StyleSheet.hairlineWidth : 0,
          borderColor: c.g5,
        }}
      />
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary }}>
        {m.label}
      </Text>
    </View>
  );
}

function ProposalCard({
  proposal,
  c,
  onConfirm,
  onAdjust,
  onReject,
}: {
  proposal: AutopilotProposal;
  c: C;
  onConfirm: () => void;
  onAdjust: () => void;
  onReject: () => void;
}) {
  const [showWhy, setShowWhy] = useState(false);
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={[styles.propIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather
            name={proposal.icon as keyof typeof Feather.glyphMap}
            size={18}
            color={c.ink}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
            {proposal.title}
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              marginTop: 2,
            }}
          >
            {proposal.detail}
          </Text>
          {!proposal.autoExecutes && (
            <View style={[styles.tag, { borderColor: c.border }]}>
              <Feather name="bell" size={10} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary }}>
                Erinnerung · du schließt sie selbst ab
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Warum? */}
      <Pressable
        onPress={() => {
          tapFeedback();
          setShowWhy((s) => !s);
        }}
        style={[styles.whyToggle, { borderColor: c.border }]}
      >
        <Feather name="help-circle" size={13} color={c.secondary} />
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, flex: 1 }}>
          Warum schlägt FoodLoop das vor?
        </Text>
        <Feather name={showWhy ? "chevron-up" : "chevron-down"} size={15} color={c.tertiary} />
      </Pressable>
      {showWhy && (
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 19,
            marginTop: 8,
          }}
        >
          {proposal.reason}
        </Text>
      )}

      {/* Actions */}
      <View style={{ marginTop: 14, gap: 8 }}>
        <PrimaryButton label={proposal.ctaLabel} onPress={onConfirm} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <SecondaryBtn label="Anpassen" icon="edit-2" onPress={onAdjust} c={c} />
          <SecondaryBtn label="Ablehnen" icon="x" onPress={onReject} c={c} />
        </View>
      </View>
    </Card>
  );
}

function SecondaryBtn({
  label,
  icon,
  onPress,
  c,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
  c: C;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.secBtn,
        { borderColor: c.border, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Feather name={icon} size={14} color={c.ink} />
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}

function HistoryRow({
  decision,
  c,
  last,
  hasReminder,
  onCancelReminder,
}: {
  decision: AutopilotDecision;
  c: C;
  last: boolean;
  hasReminder: boolean;
  onCancelReminder?: () => void;
}) {
  return (
    <View
      style={[
        styles.histRow,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: c.border,
        },
      ]}
    >
      <View
        style={[
          styles.histIcon,
          {
            backgroundColor:
              decision.status === "rejected" || decision.status === "expired"
                ? withAlpha(c.ink, 0.04)
                : withAlpha(c.ink, 0.08),
          },
        ]}
      >
        <Feather name={STATUS_ICON[decision.status]} size={13} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
          {decision.title}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 1 }}>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12,
              color: c.secondary,
            }}
          >
            {STATUS_LABEL[decision.status]}
          </Text>
          {hasReminder && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 3,
                backgroundColor: withAlpha(c.ink, 0.06),
                borderRadius: 4,
                paddingHorizontal: 5,
                paddingVertical: 2,
              }}
            >
              <Feather name="bell" size={9} color={c.secondary} />
              <Text
                style={{
                  fontFamily: "Inter_500Medium",
                  fontSize: 10,
                  color: c.secondary,
                }}
              >
                Erinnerung aktiv
              </Text>
            </View>
          )}
        </View>
      </View>
      {onCancelReminder && (
        <Pressable
          onPress={() => {
            tapFeedback();
            onCancelReminder();
          }}
          hitSlop={10}
          accessibilityLabel="Erinnerung deaktivieren"
        >
          <Feather name="bell-off" size={16} color={c.secondary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 1.4,
  },
  h1: {
    fontFamily: "Inter_700Bold",
    fontSize: 30,
    lineHeight: 35,
    marginTop: 8,
    letterSpacing: -0.5,
  },
  lede: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 12,
  },
  bodyMuted: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21 },
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  weekRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  propIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
  },
  whyToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 14,
  },
  secBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 12,
  },
  histRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  histIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
});
