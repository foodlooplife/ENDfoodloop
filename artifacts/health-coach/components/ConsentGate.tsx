/**
 * ConsentGate — generic locked-feature gate for FoodLoop.
 *
 * Wrap any feature that requires explicit user consent. When consent is
 * missing the gate renders a locked-state card; once enabled it renders
 * `children` unchanged.
 *
 * Usage:
 *   <ConsentGate
 *     granted={digitalTwinConsentGranted(consents)}
 *     icon="user"
 *     title="Digitaler Zwilling"
 *     description="Alles wird lokal auf deinem Gerät verarbeitet."
 *     onEnable={() => toggleConsent("L")}
 *   >
 *     <DigitalTwinScreen />
 *   </ConsentGate>
 */

import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { tapFeedback } from "@/components/ui";

export interface ConsentGateProps {
  /** Whether the gate is currently unlocked (consent is granted). */
  granted: boolean;
  /** Feather icon name shown in the gate card. */
  icon: React.ComponentProps<typeof Feather>["name"];
  /** Bold headline of the gate card (feature name). */
  title: string;
  /** Explanatory body text — what the feature does and how data is handled. */
  description: string;
  /** Label for the primary enable button. Defaults to "Aktivieren". */
  enableLabel?: string;
  /** Called when the user taps the primary enable button. */
  onEnable: () => void;
  /**
   * Optional secondary dismiss action — shown as a small text link below the
   * button. When omitted the dismiss row is not rendered.
   */
  onDismiss?: () => void;
  /** Label for the dismiss link. Defaults to "Nicht jetzt". */
  dismissLabel?: string;
  /** Content rendered when `granted` is true. */
  children?: React.ReactNode;
}

export function ConsentGate({
  granted,
  icon,
  title,
  description,
  enableLabel = "Aktivieren",
  onEnable,
  onDismiss,
  dismissLabel = "Nicht jetzt",
  children,
}: ConsentGateProps) {
  if (granted) return <>{children}</>;

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <LockIcon icon={icon} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{description}</Text>
        <EnableButton label={enableLabel} onPress={onEnable} />
        {onDismiss ? (
          <DismissLink label={dismissLabel} onPress={onDismiss} />
        ) : null}
      </View>
    </View>
  );
}

function LockIcon({
  icon,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
}) {
  const c = useColors();
  return (
    <View
      style={[
        styles.iconBox,
        { backgroundColor: c.surfaceSunken },
      ]}
    >
      <Feather name={icon} size={24} color={c.ink} />
    </View>
  );
}

function EnableButton({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.buttonText, { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

function DismissLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={styles.dismissWrap}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.dismissText, { color: c.tertiary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  card: {
    borderRadius: 24,
    padding: 28,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
    alignSelf: "stretch",
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    textAlign: "center",
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 22,
  },
  button: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 28,
    alignSelf: "stretch",
    alignItems: "center",
  },
  buttonText: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  dismissWrap: {
    marginTop: 14,
    padding: 8,
  },
  dismissText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
  },
});
