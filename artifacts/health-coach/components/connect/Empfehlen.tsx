import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PARTNER_CATEGORIES } from "@/lib/types";

export function Empfehlen() {
  const c = useColors();
  const { suggestPartner, partnerSuggestions } = useFoodLoop();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState<string>("");
  const [contact, setContact] = useState("");
  const [sent, setSent] = useState(false);

  const valid = name.trim().length > 1 && location.trim().length > 1;

  const submit = () => {
    if (!valid) return;
    tapFeedback();
    suggestPartner({
      name: name.trim(),
      location: location.trim(),
      category: category || "Sonstige",
      contact: contact.trim() || undefined,
    });
    setName("");
    setLocation("");
    setCategory("");
    setContact("");
    setSent(true);
  };

  if (sent) {
    return (
      <View style={styles.done}>
        <View style={[styles.doneIcon, { backgroundColor: c.ink }]}>
          <Feather name="check" size={24} color="#fff" />
        </View>
        <Text style={[styles.doneTitle, { color: c.ink }]}>Danke für deinen Tipp!</Text>
        <Text style={[styles.doneBody, { color: c.tertiary }]}>
          Wir prüfen den Partner und nehmen ihn bei Eignung in Connect auf. Du
          hast bisher {partnerSuggestions.length}{" "}
          {partnerSuggestions.length === 1 ? "Partner" : "Partner"} empfohlen.
        </Text>
        <Pressable
          onPress={() => setSent(false)}
          style={[styles.again, { borderColor: c.borderStrong }]}
        >
          <Text style={[styles.againTxt, { color: c.ink }]}>Weiteren Partner empfehlen</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ gap: 18 }}>
      <View>
        <Text style={[styles.lead, { color: c.ink }]}>
          Dein Studio ist nicht dabei?
        </Text>
        <Text style={[styles.leadSub, { color: c.tertiary }]}>
          Empfiehl uns einen Partner – wir prüfen ihn und bauen das lokale Netzwerk
          rund um deine Gesundheit weiter aus.
        </Text>
      </View>

      <Field label="Name des Studios / Partners" value={name} onChange={setName} placeholder="z. B. Athletic Club" c={c} />
      <Field label="Adresse oder Stadt" value={location} onChange={setLocation} placeholder="z. B. Sendlinger Str. 12, München" c={c} />

      <View>
        <Text style={[styles.fieldLabel, { color: c.secondary }]}>Kategorie (optional)</Text>
        <View style={styles.catWrap}>
          {PARTNER_CATEGORIES.map((cat) => {
            const on = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(on ? "" : cat)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: on ? c.ink : c.surface,
                    borderColor: on ? c.ink : c.border,
                  },
                ]}
              >
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: on ? "#fff" : c.secondary }}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Field label="Kontakt (optional)" value={contact} onChange={setContact} placeholder="E-Mail oder Telefon" c={c} />

      <Pressable
        onPress={submit}
        disabled={!valid}
        style={[styles.submit, { backgroundColor: valid ? c.ink : c.surfaceSunken }]}
      >
        <Feather name="send" size={16} color={valid ? "#fff" : c.tertiary} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: valid ? "#fff" : c.tertiary }}>
          Partner empfehlen
        </Text>
      </Pressable>
      <Text style={[styles.note, { color: c.tertiary }]}>
        Deine Empfehlung ist unverbindlich und hilft, Connect lokal relevant zu halten.
      </Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  c,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  placeholder: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View>
      <Text style={[styles.fieldLabel, { color: c.secondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.tertiary}
        style={[
          styles.input,
          { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.3 },
  leadSub: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20, marginTop: 6 },
  fieldLabel: { fontFamily: "Inter_500Medium", fontSize: 12.5, marginBottom: 8 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
  },
  catWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  submit: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
    marginTop: 4,
  },
  note: { fontFamily: "Inter_400Regular", fontSize: 11.5, lineHeight: 16, textAlign: "center" },
  done: { alignItems: "center", paddingVertical: 50, paddingHorizontal: 10 },
  doneIcon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  doneTitle: { fontFamily: "Inter_700Bold", fontSize: 20 },
  doneBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
  },
  again: { marginTop: 22, paddingHorizontal: 20, paddingVertical: 13, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  againTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
});
