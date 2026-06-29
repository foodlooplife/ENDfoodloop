import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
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

import { tapFeedback, withAlpha } from "@/components/ui";
import { formatEuro } from "@/components/shop/parts";
import { useColors } from "@/hooks/useColors";

type Params = {
  subtotalCents: string;
  discountCents: string;
  creditCents: string;
  totalCents: string;
  useCredit: string;
  codeApplied: string;
};

export default function CheckoutAddressScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<Params>();

  const [firstName, setFirstName] = useState("Anna");
  const [lastName, setLastName] = useState("Beispiel");
  const [street, setStreet] = useState("Musterstraße 12");
  const [zip, setZip] = useState("10115");
  const [city, setCity] = useState("Berlin");
  const [country, setCountry] = useState("Deutschland");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const totalCents = parseInt(params.totalCents ?? "0", 10);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!firstName.trim()) e.firstName = "Pflichtfeld";
    if (!lastName.trim()) e.lastName = "Pflichtfeld";
    if (!street.trim()) e.street = "Pflichtfeld";
    if (!zip.trim() || !/^\d{4,6}$/.test(zip.trim())) e.zip = "Ungültige PLZ";
    if (!city.trim()) e.city = "Pflichtfeld";
    return e;
  };

  const onNext = () => {
    tapFeedback();
    const e = validate();
    if (Object.keys(e).length > 0) {
      setErrors(e);
      return;
    }
    router.push({
      pathname: "/checkout/payment",
      params: {
        ...params,
        addressLine: `${firstName} ${lastName}, ${street}, ${zip} ${city}, ${country}`,
      },
    });
  };

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 32 : insets.bottom + 16;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 80,
          paddingHorizontal: 20,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back */}
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Warenkorb</Text>
        </Pressable>

        {/* Progress */}
        <StepBar step={1} c={c} />

        <Text style={[styles.heading, { color: c.ink }]}>Lieferadresse</Text>
        <Text style={[styles.sub, { color: c.secondary }]}>
          Demo-Checkout — keine echte Bestellung wird ausgelöst.
        </Text>

        {/* Form */}
        <View style={styles.form}>
          <Row>
            <Field
              label="Vorname"
              value={firstName}
              onChangeText={setFirstName}
              error={errors.firstName}
              c={c}
              autoCapitalize="words"
            />
            <Field
              label="Nachname"
              value={lastName}
              onChangeText={setLastName}
              error={errors.lastName}
              c={c}
              autoCapitalize="words"
            />
          </Row>
          <Field
            label="Straße und Hausnummer"
            value={street}
            onChangeText={setStreet}
            error={errors.street}
            c={c}
          />
          <Row>
            <Field
              label="PLZ"
              value={zip}
              onChangeText={setZip}
              error={errors.zip}
              c={c}
              keyboardType="numeric"
              flex={0.4}
            />
            <Field
              label="Stadt"
              value={city}
              onChangeText={setCity}
              error={errors.city}
              c={c}
              autoCapitalize="words"
              flex={0.6}
            />
          </Row>
          <Field
            label="Land"
            value={country}
            onChangeText={setCountry}
            c={c}
            autoCapitalize="words"
          />
        </View>

        {/* Order summary */}
        <View
          style={[
            styles.summary,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <SumRow label="Zwischensumme" value={formatEuro(parseInt(params.subtotalCents ?? "0", 10))} c={c} />
          {parseInt(params.discountCents ?? "0", 10) > 0 ? (
            <SumRow label={`Code ${params.codeApplied}`} value={`− ${formatEuro(parseInt(params.discountCents, 10))}`} c={c} />
          ) : null}
          {parseInt(params.creditCents ?? "0", 10) > 0 ? (
            <SumRow label="Wallet-Guthaben" value={`− ${formatEuro(parseInt(params.creditCents, 10))}`} c={c} />
          ) : null}
          <View style={[styles.totalLine, { borderColor: c.border }]}>
            <Text style={[styles.totalLabel, { color: c.ink }]}>Gesamt</Text>
            <Text style={[styles.totalValue, { color: c.ink }]}>
              {formatEuro(totalCents)}
            </Text>
          </View>
        </View>

        {/* Privacy note */}
        <View
          style={[
            styles.privacyNote,
            { backgroundColor: withAlpha(c.ink, 0.04) },
          ]}
        >
          <Feather name="lock" size={12} color={c.secondary} />
          <Text style={[styles.privacyTxt, { color: c.secondary }]}>
            Adressdaten werden nur für diese Bestellung verarbeitet und nicht
            gespeichert (Demo).
          </Text>
        </View>
      </ScrollView>

      {/* CTA */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: c.background,
            borderColor: c.border,
            paddingBottom: bottomPad,
          },
        ]}
      >
        <Pressable
          onPress={onNext}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
          ]}
        >
          <Text style={styles.ctaTxt}>Weiter zur Zahlung</Text>
          <Feather name="arrow-right" size={17} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function StepBar({ step, c }: { step: number; c: ReturnType<typeof useColors> }) {
  const steps = ["Adresse", "Zahlung", "Bestätigung"];
  return (
    <View style={styles.stepBar}>
      {steps.map((label, i) => {
        const active = i + 1 === step;
        const done = i + 1 < step;
        return (
          <React.Fragment key={label}>
            <View style={styles.stepItem}>
              <View
                style={[
                  styles.stepDot,
                  {
                    backgroundColor: done || active ? c.ink : c.surface,
                    borderColor: done || active ? c.ink : c.border,
                  },
                ]}
              >
                {done ? (
                  <Feather name="check" size={11} color="#fff" />
                ) : (
                  <Text style={[styles.stepNum, { color: active ? "#fff" : c.tertiary }]}>
                    {i + 1}
                  </Text>
                )}
              </View>
              <Text style={[styles.stepLabel, { color: active ? c.ink : c.tertiary }]}>
                {label}
              </Text>
            </View>
            {i < steps.length - 1 ? (
              <View
                style={[
                  styles.stepLine,
                  { backgroundColor: i + 1 < step ? c.ink : c.border },
                ]}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", gap: 10 }}>{children}</View>;
}

function Field({
  label,
  value,
  onChangeText,
  error,
  c,
  keyboardType,
  autoCapitalize,
  flex = 1,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string;
  c: ReturnType<typeof useColors>;
  keyboardType?: "numeric" | "default";
  autoCapitalize?: "none" | "words" | "sentences";
  flex?: number;
}) {
  return (
    <View style={{ flex, marginBottom: 14 }}>
      <Text style={[styles.label, { color: c.secondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(v) => onChangeText(v)}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize={autoCapitalize ?? "sentences"}
        style={[
          styles.input,
          {
            color: c.ink,
            backgroundColor: c.surface,
            borderColor: error ? c.ink : c.border,
          },
        ]}
        placeholderTextColor={c.tertiary}
      />
      {error ? (
        <Text style={[styles.errorTxt, { color: c.secondary }]}>{error}</Text>
      ) : null}
    </View>
  );
}

function SumRow({
  label,
  value,
  c,
}: {
  label: string;
  value: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumLabel, { color: c.secondary }]}>{label}</Text>
      <Text style={[styles.sumValue, { color: c.secondary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginLeft: -6,
    marginBottom: 20,
  },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  stepBar: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 28,
  },
  stepItem: { alignItems: "center", gap: 4 },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  stepNum: { fontFamily: "Inter_700Bold", fontSize: 12 },
  stepLabel: { fontFamily: "Inter_500Medium", fontSize: 11 },
  stepLine: { flex: 1, height: 1.5, marginBottom: 14, marginHorizontal: 4 },
  heading: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5, marginBottom: 6 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 13.5, marginBottom: 24, lineHeight: 19 },
  form: { gap: 0 },
  label: { fontFamily: "Inter_500Medium", fontSize: 13, marginBottom: 6 },
  input: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorTxt: { fontFamily: "Inter_400Regular", fontSize: 11.5, marginTop: 4 },
  summary: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 8,
    marginBottom: 14,
  },
  sumRow: { flexDirection: "row", justifyContent: "space-between" },
  sumLabel: { fontFamily: "Inter_500Medium", fontSize: 13.5 },
  sumValue: { fontFamily: "Inter_500Medium", fontSize: 13.5, fontVariant: ["tabular-nums"] },
  totalLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  totalLabel: { fontFamily: "Inter_700Bold", fontSize: 15 },
  totalValue: { fontFamily: "Inter_700Bold", fontSize: 17, fontVariant: ["tabular-nums"] },
  privacyNote: {
    flexDirection: "row",
    gap: 9,
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
  },
  privacyTxt: { fontFamily: "Inter_400Regular", fontSize: 12, flex: 1, lineHeight: 17 },
  footer: {
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
  },
  ctaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
});
