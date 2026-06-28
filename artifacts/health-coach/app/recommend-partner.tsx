import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PARTNER_CATEGORIES } from "@/lib/types";

export default function RecommendPartnerScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { suggestPartner } = useFoodLoop();

  const [category, setCategory] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [sent, setSent] = useState(false);

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const valid = category.length > 0 && name.trim().length > 1;

  const submit = () => {
    if (!valid) return;
    tapFeedback();
    suggestPartner({
      name: name.trim(),
      location: [address.trim(), city.trim()].filter(Boolean).join(", ") || "–",
      category,
      contact: website.trim() || undefined,
      description: description.trim() || undefined,
    });
    setSent(true);
  };

  if (sent) {
    return (
      <View style={[styles.center, { backgroundColor: c.background, paddingHorizontal: 30 }]}>
        <View style={[styles.doneIcon, { backgroundColor: c.ink }]}>
          <Feather name="check" size={28} color="#fff" />
        </View>
        <Text style={[styles.doneTitle, { color: c.ink }]}>Danke für deinen Tipp!</Text>
        <Text style={[styles.doneBody, { color: c.tertiary }]}>
          Wir prüfen den Partner und nehmen ihn bei Eignung in Connect auf.
        </Text>
        <Pressable onPress={() => router.back()} style={[styles.doneCta, { backgroundColor: c.ink }]}>
          <Text style={styles.doneCtaTxt}>Zurück zu Empfehlen</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
        </Pressable>

        <Text style={[styles.title, { color: c.ink }]}>Partner empfehlen</Text>
        <Text style={[styles.subTitle, { color: c.tertiary }]}>
          Pflichtfelder: Kategorie und Name.
        </Text>

        {/* Kategorie (required) */}
        <View style={{ marginTop: 24 }}>
          <Text style={[styles.fieldLabel, { color: c.secondary }]}>
            Kategorie <Text style={{ color: c.ink }}>*</Text>
          </Text>
          <View style={styles.catWrap}>
            {PARTNER_CATEGORIES.map((cat) => {
              const on = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => { tapFeedback(); setCategory(on ? "" : cat); }}
                  style={[styles.catChip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.border }]}
                >
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: on ? "#fff" : c.secondary }}>{cat}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <FieldInput label="Name des Studios / Partners" required value={name} onChange={setName} placeholder="z. B. Athletic Club" c={c} />
        <FieldInput label="Stadt" value={city} onChange={setCity} placeholder="z. B. München" c={c} />
        <FieldInput label="Adresse" value={address} onChange={setAddress} placeholder="z. B. Sendlinger Str. 12" c={c} />
        <FieldInput label="Website" value={website} onChange={setWebsite} placeholder="z. B. https://studio.de" c={c} keyboard="url" />

        {/* Beschreibung (multiline) */}
        <View style={{ marginTop: 18 }}>
          <Text style={[styles.fieldLabel, { color: c.secondary }]}>Beschreibung (optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Was macht diesen Partner besonders?"
            placeholderTextColor={c.tertiary}
            multiline
            style={[styles.multiInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>

        <Pressable
          onPress={submit}
          disabled={!valid}
          style={[styles.cta, { backgroundColor: valid ? c.ink : c.surfaceSunken, marginTop: 28 }]}
        >
          <Feather name="send" size={16} color={valid ? "#fff" : c.tertiary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: valid ? "#fff" : c.tertiary }}>Absenden</Text>
        </Pressable>
        <Text style={[styles.note, { color: c.tertiary }]}>Deine Empfehlung ist unverbindlich.</Text>
      </ScrollView>
    </View>
  );
}

function FieldInput({ label, required, value, onChange, placeholder, c, keyboard }: {
  label: string; required?: boolean; value: string;
  onChange: (s: string) => void; placeholder: string;
  c: ReturnType<typeof useColors>; keyboard?: "url" | "default";
}) {
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={[styles.fieldLabel, { color: c.secondary }]}>
        {label}{required ? <Text style={{ color: c.ink }}> *</Text> : " (optional)"}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.tertiary}
        keyboardType={keyboard === "url" ? "url" : "default"}
        autoCapitalize={keyboard === "url" ? "none" : "sentences"}
        style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 14, marginLeft: -6 },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5 },
  subTitle: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20, marginTop: 6 },
  fieldLabel: { fontFamily: "Inter_500Medium", fontSize: 12.5, marginBottom: 8 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontFamily: "Inter_400Regular", fontSize: 15 },
  multiInput: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontFamily: "Inter_400Regular", fontSize: 15, minHeight: 90, textAlignVertical: "top" },
  catWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 15, borderRadius: 16 },
  note: { fontFamily: "Inter_400Regular", fontSize: 12, textAlign: "center", marginTop: 12 },
  doneIcon: { width: 64, height: 64, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  doneTitle: { fontFamily: "Inter_700Bold", fontSize: 22, marginTop: 18 },
  doneBody: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 8 },
  doneCta: { paddingHorizontal: 26, paddingVertical: 14, borderRadius: 16, marginTop: 24 },
  doneCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },
});
