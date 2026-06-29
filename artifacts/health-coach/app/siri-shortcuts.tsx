import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import React from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { SIRI_INTENTS, type SiriIntent } from "@/lib/siriIntents";

export default function SiriShortcutsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 16 : insets.top + 8;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom + 20;

  const handleOpenURL = (url: string) => {
    tapFeedback();
    Linking.openURL(url).catch(() => {
      router.push(url.replace("foodloop://", "") as any);
    });
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{
        paddingTop: topPad,
        paddingHorizontal: 20,
        paddingBottom: bottomPad + 24,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heroRow}>
        <View style={[styles.heroIcon, { backgroundColor: c.ink }]}>
          <Feather name="mic" size={22} color={c.primaryForeground} />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 22,
              color: c.ink,
              letterSpacing: -0.5,
            }}
          >
            Siri & Sprachbefehle
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              marginTop: 3,
              lineHeight: 18,
            }}
          >
            Steuere FoodLoop mit deiner Stimme
          </Text>
        </View>
      </View>

      {Platform.OS !== "ios" && (
        <View
          style={[
            styles.banner,
            { backgroundColor: c.surfaceSunken, borderColor: c.border },
          ]}
        >
          <Feather name="info" size={14} color={c.secondary} />
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              flex: 1,
              lineHeight: 18,
            }}
          >
            Siri-Kurzbefehle sind exklusiv auf iOS verfügbar und benötigen einen
            nativen EAS-Build.
          </Text>
        </View>
      )}

      <Text
        style={[styles.sectionLabel, { color: c.tertiary, marginTop: 24 }]}
      >
        Verfügbare Befehle
      </Text>
      <View style={{ gap: 10 }}>
        {SIRI_INTENTS.map((intent) => (
          <IntentCard
            key={intent.id}
            intent={intent}
            onPress={() => handleOpenURL(intent.deepLink)}
          />
        ))}
      </View>

      <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 28 }]}>
        So richtest du es ein
      </Text>
      <View
        style={[
          styles.guideCard,
          { backgroundColor: c.surface, borderColor: c.border },
        ]}
      >
        {SETUP_STEPS.map((step, i) => (
          <View key={i} style={styles.stepRow}>
            <View style={[styles.stepNum, { borderColor: c.borderStrong }]}>
              <Text
                style={{
                  fontFamily: "Inter_700Bold",
                  fontSize: 11,
                  color: c.ink,
                }}
              >
                {i + 1}
              </Text>
            </View>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 14,
                color: c.secondary,
                flex: 1,
                lineHeight: 20,
              }}
            >
              {step}
            </Text>
          </View>
        ))}
      </View>

      <View
        style={[
          styles.noteCard,
          { backgroundColor: c.surfaceSunken, borderColor: c.border },
        ]}
      >
        <Feather
          name="zap"
          size={14}
          color={c.secondary}
          style={{ marginTop: 1 }}
        />
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            flex: 1,
            lineHeight: 19,
          }}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>
            Vorgeschlagene Kurzbefehle:{" "}
          </Text>
          FoodLoop meldet iOS automatisch, welche Aktionen du häufig nutzt.
          Siri schlägt sie dann proaktiv auf dem Sperrbildschirm und in
          Spotlight vor — ohne dass du etwas einrichten musst.
        </Text>
      </View>

      <View
        style={[
          styles.noteCard,
          {
            backgroundColor: c.surfaceSunken,
            borderColor: c.border,
            marginTop: 8,
          },
        ]}
      >
        <Feather
          name="tool"
          size={14}
          color={c.secondary}
          style={{ marginTop: 1 }}
        />
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            flex: 1,
            lineHeight: 19,
          }}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>
            Nativer Build erforderlich:{" "}
          </Text>
          Siri-Integration ist aktiv, sobald du die App über EAS Build
          (Development oder Preview) auf einem echten iPhone installierst.
          Expo Go unterstützt diese Funktion nicht.
        </Text>
      </View>
    </ScrollView>
  );
}

function IntentCard({
  intent,
  onPress,
}: {
  intent: SiriIntent;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.intentCard,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
        },
        pressed && { opacity: 0.75 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${intent.title} testen`}
    >
      <View style={[styles.intentIcon, { backgroundColor: c.ink }]}>
        <Feather
          name={intent.icon as any}
          size={16}
          color={c.primaryForeground}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 15,
            color: c.ink,
          }}
        >
          {intent.title}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            marginTop: 2,
            lineHeight: 18,
          }}
        >
          {intent.subtitle}
        </Text>
        <View style={styles.phraseRow}>
          <Feather name="mic" size={11} color={c.tertiary} />
          <Text
            style={{
              fontFamily: "Inter_500Medium",
              fontSize: 12,
              color: c.tertiary,
              fontStyle: "italic",
            }}
          >
            „{intent.suggestedPhrase}"
          </Text>
        </View>
      </View>
      <Feather name="chevron-right" size={16} color={c.tertiary} />
    </Pressable>
  );
}

const SETUP_STEPS = [
  "Öffne die Kurzbefehle-App auf deinem iPhone (vorinstalliert unter iOS 12+).",
  'Tippe oben rechts auf das „+", dann auf „Neue Verknüpfung".',
  'Tippe auf „Aktion hinzufügen" → suche nach „URL öffnen".',
  "Gib einen der FoodLoop-Links aus der Liste oben ein (z. B. foodloop:///breathwork).",
  'Tippe oben auf „Verknüpfung" und vergib einen Namen wie „Atemübung starten".',
  'Tippe auf die drei Punkte \u2192 \u201eZu Siri hinzuf\u00fcgen\u201c \u2192 sprich deinen Befehl ein.',
];

const styles = StyleSheet.create({
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 4,
  },
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  banner: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
    alignItems: "flex-start",
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  intentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  intentIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  phraseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 5,
  },
  guideCard: {
    padding: 18,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  stepRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  noteCard: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "flex-start",
    marginTop: 16,
  },
});
