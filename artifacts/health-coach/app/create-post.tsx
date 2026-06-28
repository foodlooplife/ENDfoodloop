import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useState } from "react";
import {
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

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import type { PillarKey } from "@/lib/types";

const PILLARS: { key: PillarKey; label: string; icon: string }[] = [
  { key: "recover", label: "Recover", icon: "moon" },
  { key: "move", label: "Move", icon: "activity" },
  { key: "fuel", label: "Fuel", icon: "coffee" },
  { key: "mind", label: "Mind", icon: "wind" },
];

const MAX_LEN = 280;

export default function CreatePostScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { createPost } = useFoodLoop();

  const [text, setText] = useState("");
  const [metric, setMetric] = useState("");
  const [pillar, setPillar] = useState<PillarKey>("move");
  const [imageUri, setImageUri] = useState<string | undefined>(undefined);

  const canPost = text.trim().length >= 3;

  const pickImage = async () => {
    tapFeedback();
    if (Platform.OS === "web") {
      Alert.alert(
        "Nur in der App",
        "Das Anhängen von Fotos ist in der nativen iOS-App verfügbar.",
        [{ text: "OK" }],
      );
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Zugriff erforderlich",
          "Erlaube den Foto-Zugriff in den Einstellungen, um ein Bild anzuhängen.",
          [{ text: "OK" }],
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setImageUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert("Fehler", "Das Bild konnte nicht geladen werden.", [
        { text: "OK" },
      ]);
    }
  };

  const submit = () => {
    if (!canPost) return;
    tapFeedback();
    createPost({
      text,
      pillar,
      metric: metric.trim() || undefined,
      imageUri,
    });
    router.back();
  };

  const topPad = Platform.OS === "web" ? 20 : insets.top + 8;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: topPad, borderBottomColor: c.border }]}>
          <Pressable onPress={() => { tapFeedback(); router.back(); }} hitSlop={10}>
            <Text style={[styles.cancel, { color: c.tertiary }]}>Abbrechen</Text>
          </Pressable>
          <Text style={[styles.title, { color: c.ink }]}>Beitrag teilen</Text>
          <Pressable onPress={submit} hitSlop={10} disabled={!canPost}>
            <Text
              style={[
                styles.post,
                { color: canPost ? c.ink : c.tertiary, opacity: canPost ? 1 : 0.5 },
              ]}
            >
              Posten
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Pillar picker */}
          <Text style={[styles.label, { color: c.tertiary }]}>THEMA</Text>
          <View style={styles.pillarRow}>
            {PILLARS.map((p) => {
              const on = pillar === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => { tapFeedback(); setPillar(p.key); }}
                  style={[
                    styles.pillarChip,
                    {
                      backgroundColor: on ? c.ink : c.surface,
                      borderColor: on ? c.ink : c.border,
                    },
                  ]}
                >
                  <Feather name={p.icon as never} size={13} color={on ? "#fff" : c.secondary} />
                  <Text style={[styles.pillarTxt, { color: on ? "#fff" : c.secondary }]}>
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Text */}
          <Text style={[styles.label, { color: c.tertiary, marginTop: 22 }]}>
            DEIN FORTSCHRITT
          </Text>
          <View style={[styles.textBox, { backgroundColor: c.surface, borderColor: c.border }]}>
            <TextInput
              value={text}
              onChangeText={(t) => t.length <= MAX_LEN && setText(t)}
              placeholder="Was hast du heute geschafft? Teile relativen Fortschritt – keine konkreten Gesundheitswerte."
              placeholderTextColor={c.tertiary}
              style={[styles.textInput, { color: c.ink }]}
              multiline
              autoFocus
            />
            <Text style={[styles.counter, { color: c.tertiary }]}>
              {text.length}/{MAX_LEN}
            </Text>
          </View>

          {/* Metric (optional) */}
          <Text style={[styles.label, { color: c.tertiary, marginTop: 22 }]}>
            HIGHLIGHT (OPTIONAL)
          </Text>
          <View style={[styles.metricBox, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Feather name="trending-up" size={15} color={c.tertiary} />
            <TextInput
              value={metric}
              onChangeText={(t) => t.length <= 40 && setMetric(t)}
              placeholder="z. B. „5 Tage in Folge dran"
              placeholderTextColor={c.tertiary}
              style={[styles.metricInput, { color: c.ink }]}
            />
          </View>

          {/* Image (optional) */}
          <Text style={[styles.label, { color: c.tertiary, marginTop: 22 }]}>
            FOTO (OPTIONAL)
          </Text>
          {imageUri ? (
            <View style={[styles.imageWrap, { borderColor: c.border }]}>
              <Image source={{ uri: imageUri }} style={styles.image} contentFit="cover" />
              <Pressable
                onPress={() => { tapFeedback(); setImageUri(undefined); }}
                style={styles.imageRemove}
                hitSlop={8}
              >
                <Feather name="x" size={16} color="#fff" />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={pickImage}
              style={[styles.imagePick, { backgroundColor: c.surface, borderColor: c.border }]}
            >
              <Feather name="image" size={18} color={c.secondary} />
              <Text style={[styles.imagePickTxt, { color: c.secondary }]}>
                Bild hinzufügen
              </Text>
            </Pressable>
          )}

          {/* Privacy note */}
          <View style={[styles.privacy, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
            <Feather name="shield" size={14} color={c.secondary} />
            <Text style={[styles.privacyTxt, { color: c.secondary }]}>
              Privatsphäre zuerst: Es gibt keine Follower- oder Like-Zähler. Teile
              relativen Fortschritt statt konkreter Gesundheitswerte.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  cancel: { fontFamily: "Inter_500Medium", fontSize: 15 },
  post: { fontFamily: "Inter_700Bold", fontSize: 15 },

  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 10,
  },

  pillarRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pillarChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillarTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  textBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 14,
  },
  textInput: {
    fontFamily: "Inter_400Regular",
    fontSize: 15.5,
    lineHeight: 22,
    minHeight: 110,
    textAlignVertical: "top",
  },
  counter: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    textAlign: "right",
    marginTop: 6,
  },

  metricBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  metricInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 14.5, padding: 0 },

  imagePick: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
    borderRadius: 16,
    paddingVertical: 22,
  },
  imagePickTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  imageWrap: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  image: { width: "100%", height: 200 },
  imageRemove: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },

  privacy: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    marginTop: 26,
  },
  privacyTxt: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 18 },
});
