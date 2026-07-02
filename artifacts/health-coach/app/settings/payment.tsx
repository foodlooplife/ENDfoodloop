import { Feather } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { withAlpha } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useColors } from "@/hooks/useColors";
import { useCreateBillingPortal } from "@workspace/api-client-react";

type BillingAddress = {
  name: string;
  line1: string;
  postalCode: string;
  city: string;
  country: string;
};

const EMPTY_ADDRESS: BillingAddress = {
  name: "",
  line1: "",
  postalCode: "",
  city: "",
  country: "DE",
};

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  autoCapitalize,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  keyboardType?: React.ComponentProps<typeof TextInput>["keyboardType"];
}) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={c.tertiary}
        autoCapitalize={autoCapitalize ?? "words"}
        keyboardType={keyboardType}
        style={[
          styles.input,
          {
            fontFamily: "Inter_400Regular",
            fontSize: 15,
            color: c.ink,
            backgroundColor: c.surface,
            borderColor: c.border,
            borderRadius: 12,
          },
        ]}
      />
    </View>
  );
}

export default function PaymentSettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [address, setAddress] = useState<BillingAddress>(EMPTY_ADDRESS);
  const [savingAddress, setSavingAddress] = useState(false);

  const portalMutation = useCreateBillingPortal();

  const handleOpenPortal = () => {
    portalMutation.mutate(
      {},
      {
        onSuccess: (data) => {
          if (data.url) {
            const Linking = require("react-native").Linking as typeof import("react-native").Linking;
            void Linking.openURL(data.url);
          }
        },
        onError: () => {
          showToast({ message: "Portal konnte nicht geöffnet werden", icon: "alert-circle" });
        },
      },
    );
  };

  const handleSaveAddress = async () => {
    const { name, line1, postalCode, city, country } = address;
    if (!name.trim() || !line1.trim() || !postalCode.trim() || !city.trim() || !country.trim()) {
      Alert.alert("Fehlende Felder", "Bitte alle Pflichtfelder ausfüllen.");
      return;
    }
    setSavingAddress(true);
    try {
      const res = await fetch("/api/billing/billing-address", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, line1, postalCode, city, country }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message ?? "Fehler beim Speichern");
      }
      showToast({ message: "Rechnungsadresse gespeichert", icon: "check" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unbekannter Fehler";
      Alert.alert("Fehler", msg);
    } finally {
      setSavingAddress(false);
    }
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: "Zahlungseinstellungen",
          headerStyle: { backgroundColor: c.background },
          headerTintColor: c.ink,
          headerTitleStyle: { fontFamily: "Inter_600SemiBold", fontSize: 17, color: c.ink },
          headerShadowVisible: false,
          headerBackTitle: "Zurück",
        }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={topPad + 56}
      >
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 28 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Zahlungsmethode */}
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  backgroundColor: withAlpha(c.ink, 0.07),
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Feather name="credit-card" size={15} color={c.ink} />
              </View>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 17, color: c.ink, letterSpacing: -0.3 }}>
                Zahlungsmethode
              </Text>
            </View>

            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, lineHeight: 20 }}>
              Zahlungsmethoden werden sicher über Stripe verwaltet. Über das
              Kundenportal kannst du eine neue Karte hinterlegen oder bestehende
              Methoden entfernen.
            </Text>

            <Pressable
              onPress={handleOpenPortal}
              disabled={portalMutation.isPending}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: c.ink,
                  opacity: pressed || portalMutation.isPending ? 0.7 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Stripe Kundenportal öffnen"
            >
              {portalMutation.isPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Feather name="external-link" size={15} color="#fff" />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
                    Kundenportal öffnen
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          {/* Rechnungsadresse */}
          <View style={{ gap: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  backgroundColor: withAlpha(c.ink, 0.07),
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Feather name="map-pin" size={15} color={c.ink} />
              </View>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 17, color: c.ink, letterSpacing: -0.3 }}>
                Rechnungsadresse
              </Text>
            </View>

            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, lineHeight: 20 }}>
              Wird auf Rechnungen gedruckt und für zukünftige Stripe-Checkouts
              vorausgefüllt.
            </Text>

            <Field
              label="Name / Firma"
              value={address.name}
              onChangeText={(v) => setAddress((a) => ({ ...a, name: v }))}
              placeholder="Max Mustermann"
            />
            <Field
              label="Straße & Hausnummer"
              value={address.line1}
              onChangeText={(v) => setAddress((a) => ({ ...a, line1: v }))}
              placeholder="Musterstraße 1"
            />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ width: 100 }}>
                <Field
                  label="PLZ"
                  value={address.postalCode}
                  onChangeText={(v) => setAddress((a) => ({ ...a, postalCode: v }))}
                  placeholder="10115"
                  autoCapitalize="none"
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Stadt"
                  value={address.city}
                  onChangeText={(v) => setAddress((a) => ({ ...a, city: v }))}
                  placeholder="Berlin"
                />
              </View>
            </View>
            <Field
              label="Land (ISO-Code)"
              value={address.country}
              onChangeText={(v) => setAddress((a) => ({ ...a, country: v.toUpperCase() }))}
              placeholder="DE"
              autoCapitalize="characters"
            />

            <Pressable
              onPress={() => void handleSaveAddress()}
              disabled={savingAddress}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: c.ink,
                  opacity: pressed || savingAddress ? 0.7 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Rechnungsadresse speichern"
            >
              {savingAddress ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Feather name="save" size={15} color="#fff" />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>
                    Adresse speichern
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          <CoreNavBar />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
