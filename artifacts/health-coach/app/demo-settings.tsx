import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

// ─── Feature navigation entries ─────────────────────────────────────────────
const FEATURE_SCREENS = [
  { icon: "activity" as const,     label: "Today / Health Control Center", route: "/"                   as never },
  { icon: "message-circle" as const, label: "AI Coach",                    route: "/(tabs)/coach"        as never },
  { icon: "grid" as const,         label: "Pillar Overview",               route: "/(tabs)/pillars"      as never },
  { icon: "compass" as const,      label: "Connect",                       route: "/(tabs)/discover"     as never },
  { icon: "user" as const,         label: "Profil",                        route: "/(tabs)/profile"      as never },
  { icon: "shopping-bag" as const, label: "Shop",                          route: "/shop"                as never },
  { icon: "navigation" as const,   label: "Travel Mode",                   route: "/travel"              as never },
  { icon: "moon" as const,         label: "Recovery Mode",                 route: "/recovery"            as never },
  { icon: "activity" as const,     label: "Lab Timeline",                  route: "/lab-timeline"        as never },
  { icon: "activity" as const,     label: "Reha-Modus",                    route: "/rehab"               as never },
  { icon: "compass" as const,      label: "Autopilot",                     route: "/autopilot"           as never },
  { icon: "shield" as const,       label: "Prävention & Versicherung",     route: "/prevention"          as never },
  { icon: "award" as const,        label: "Mitgliedschaft",                route: "/membership"          as never },
  { icon: "gift" as const,         label: "Rewards",                       route: "/rewards"             as never },
  { icon: "credit-card" as const,  label: "Wallet",                        route: "/wallet"              as never },
  { icon: "briefcase" as const,    label: "Corporate Dashboard",           route: "/corporate"           as never },
  { icon: "trending-up" as const,  label: "Investor Dashboard",            route: "/investor"            as never },
  { icon: "cpu" as const,          label: "Connected Apps & Devices",      route: "/connected-apps"      as never },
  { icon: "bell" as const,         label: "Benachrichtigungen",            route: "/notifications"       as never },
];

// ─── Consent toggles ─────────────────────────────────────────────────────────
const CONSENT_LABELS: Record<string, string> = {
  A: "Basisfunktionen",
  B: "Personalisierung",
  C: "Gesundheitsdaten",
  D: "Standortdaten",
  E: "Drittanbieter",
  F: "Forschungsfreigabe",
  G: "Anonyme Forschung",
  H: "Prävention & Versicherung",
  J: "KI-Verarbeitung (LLM Coach)",
};

export default function DemoSettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    demoMode,
    setDemoMode,
    consents,
    toggleConsent,
    enableAllConsents,
    reseed,
    resetOnboarding,
  } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const onEnableAll = () => {
    Alert.alert(
      "Alle Einwilligungen aktivieren",
      "Hiermit werden alle Einwilligungsblöcke für die Demo aktiviert. Möchtest du fortfahren?",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Alle aktivieren",
          onPress: () => enableAllConsents(),
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 16,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backBtn,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Feather name="arrow-left" size={20} color={c.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.5 }}>
              Demo-Einstellungen
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 2 }}>
              Interne Testumgebung — nicht für Endnutzer
            </Text>
          </View>
        </View>

        {/* Demo Mode master toggle */}
        <View
          style={[
            styles.masterCard,
            { backgroundColor: demoMode ? c.ink : c.surface, borderColor: c.border },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: "Inter_700Bold",
                fontSize: 17,
                color: demoMode ? "#fff" : c.ink,
                letterSpacing: -0.3,
              }}
            >
              Demo-Modus
            </Text>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 13,
                color: demoMode ? "rgba(255,255,255,0.65)" : c.secondary,
                marginTop: 3,
              }}
            >
              {demoMode
                ? "Aktiv — alle Premium-Features freigeschaltet"
                : "Inaktiv — reguläre Entitlement-Prüfung"}
            </Text>
          </View>
          <Switch
            value={demoMode}
            onValueChange={setDemoMode}
            trackColor={{ false: c.surfaceSunken, true: "#fff" }}
            thumbColor={demoMode ? c.ink : c.g4}
          />
        </View>

        {/* Quick actions */}
        <SectionLabel label="Schnellaktionen" />
        <View style={{ gap: 10 }}>
          <ActionRow
            icon="check-square"
            label="Alle Einwilligungen aktivieren"
            subtitle="Schaltet alle Consent-Blöcke A–J frei"
            onPress={onEnableAll}
          />
          <ActionRow
            icon="refresh-ccw"
            label="Demo-Daten zurücksetzen"
            subtitle="Setzt alle Aktionen und Käufe zurück"
            onPress={reseed}
          />
          <ActionRow
            icon="play-circle"
            label="Onboarding neu starten"
            subtitle="Zeigt den Onboarding-Flow erneut"
            onPress={resetOnboarding}
          />
        </View>

        {/* Consent toggles */}
        <SectionLabel label="Einwilligungsblöcke (DSGVO)" />
        <View style={{ gap: 8 }}>
          {consents.map((block) => (
            <View
              key={block.id}
              style={[
                styles.consentRow,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
                  {block.id} — {CONSENT_LABELS[block.id] ?? block.title}
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 12,
                    color: c.tertiary,
                    marginTop: 1,
                  }}
                  numberOfLines={1}
                >
                  {block.purpose}
                </Text>
              </View>
              <Switch
                value={block.enabled}
                onValueChange={() => toggleConsent(block.id)}
                trackColor={{ false: c.surfaceSunken, true: c.ink }}
                thumbColor="#fff"
              />
            </View>
          ))}
        </View>

        {/* Feature navigation */}
        <SectionLabel label="Feature-Navigation" />
        <View style={{ gap: 8 }}>
          {FEATURE_SCREENS.map((f) => (
            <Pressable
              key={f.route}
              onPress={() => router.push(f.route)}
              style={({ pressed }) => [
                styles.featureRow,
                { backgroundColor: c.surface, borderColor: c.border },
                pressed && { opacity: 0.85 },
              ]}
            >
              <View style={[styles.featureIcon, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
                <Feather name={f.icon} size={15} color={c.ink} />
              </View>
              <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink }}>
                {f.label}
              </Text>
              <Feather name="chevron-right" size={16} color={c.tertiary} />
            </Pressable>
          ))}
        </View>

        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 11,
            color: c.g6,
            textAlign: "center",
            marginTop: 32,
          }}
        >
          FoodLoop — Interne Demo v1 · Nicht für öffentliche Nutzung
        </Text>
      </ScrollView>
    </View>
  );
}

function SectionLabel({ label }: { label: string }) {
  const c = useColors();
  return (
    <Text
      style={{
        fontFamily: "Inter_700Bold",
        fontSize: 12,
        color: c.tertiary,
        letterSpacing: 0.8,
        textTransform: "uppercase",
        marginTop: 28,
        marginBottom: 10,
      }}
    >
      {label}
    </Text>
  );
}

function ActionRow({
  icon,
  label,
  subtitle,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  subtitle: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.featureRow,
        { backgroundColor: c.surface, borderColor: c.border },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={[styles.featureIcon, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
        <Feather name={icon} size={15} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{label}</Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
          {subtitle}
        </Text>
      </View>
      <Feather name="chevron-right" size={16} color={c.tertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  masterCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 18,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  featureIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
