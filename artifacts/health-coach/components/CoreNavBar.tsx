/**
 * CoreNavBar — der wiederkehrende Rückweg zum Kernbereich der App.
 *
 * Wird an das Ende jedes Nebenbereich-Screens gesetzt (Rehab, Corporate,
 * Travel, Wallet, Rewards, Wrapped, Community, Artikel, Challenges,
 * Checkout, Booking, Settings, …) und ersetzt die reine "Zurück"-Pfeil-
 * Navigation durch drei klare, immer gleiche Ziele:
 *   Home (Tagesübersicht) · Coach fragen · Alle Säulen
 *
 * `variant="footer"`  — volle Leiste am Ende des Screens (Nebenbereiche).
 * `variant="inline"`  — kompakte Zeile ohne "Home"-Ziel, für Kernscreens
 *                        (Home, Twin, Säulen-Detail, Community, Shop), die
 *                        bereits über die Tab-Bar erreichbar sind und nur
 *                        den wiederkehrenden Coach/Pillars-Einstieg brauchen.
 *
 * Verwendung:
 *   <CoreNavBar />                    // Nebenbereich-Footer
 *   <CoreNavBar variant="inline" />   // Kernscreen-Kurzzugriff
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

interface Props {
  variant?: "footer" | "inline";
  /** Overrides the default "Zur Startseite" label, e.g. "Zurück zum Plan". */
  homeLabel?: string;
}

function NavButton({
  icon,
  label,
  emphasized,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  emphasized?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btn,
        emphasized
          ? { backgroundColor: c.ink }
          : { backgroundColor: c.surfaceSunken, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Feather name={icon} size={14} color={emphasized ? "#fff" : c.ink} />
      <Text
        style={[
          styles.btnText,
          { color: emphasized ? "#fff" : c.ink },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CoreNavBar({ variant = "footer", homeLabel = "Zur Startseite" }: Props) {
  const c = useColors();

  return (
    <View style={[styles.wrap, variant === "footer" && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 22, paddingTop: 16 }]}>
      {variant === "footer" ? (
        <NavButton
          icon="home"
          label={homeLabel}
          emphasized
          onPress={() => router.push("/(tabs)" as any)}
        />
      ) : null}
      <NavButton icon="message-circle" label="Coach fragen" onPress={() => router.push("/(tabs)/coach" as any)} />
      <NavButton icon="grid" label="Alle Säulen" onPress={() => router.push("/(tabs)/pillars" as any)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  btnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: -0.1,
  },
});
