import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useCreateCommunityPost,
  useGetConnectVerificationStatus,
  useListConnectFriends,
  type CreateCommunityPostInputVisibility,
} from "@workspace/api-client-react";

import { showToast } from "@/components/StatusToast";
import { VerificationBadge } from "@/components/connect/VerificationBadge";
import { tapFeedback } from "@/components/ui";
import { PILLAR_ICON, PILLAR_LABEL, visibilityHint } from "@/lib/connectFormat";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";

type Vis = CreateCommunityPostInputVisibility;

const PILLARS = ["recover", "move", "fuel", "mind"] as const;

export default function ConnectComposeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const inval = useConnectInvalidate();

  const verif = useGetConnectVerificationStatus();
  const canPublic = Boolean(verif.data?.isVerified && verif.data?.publicPostingEnabled);
  const friendsQ = useListConnectFriends();
  const create = useCreateCommunityPost();

  const [caption, setCaption] = useState("");
  const [pillar, setPillar] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Vis>("friends");
  const [disclaimer, setDisclaimer] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);

  const friends = friendsQ.data?.friends ?? [];

  const visOptions: { id: Vis; gated?: boolean }[] = useMemo(
    () => [
      { id: "friends" },
      { id: "selected_friends" },
      { id: "private" },
      { id: "public", gated: true },
      { id: "followers", gated: true },
    ],
    [],
  );

  const toggleSelected = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const canSubmit =
    caption.trim().length > 0 &&
    !create.isPending &&
    (visibility !== "selected_friends" || selected.length > 0);

  const submit = () => {
    if (!canSubmit) return;
    tapFeedback();
    create.mutate(
      {
        data: {
          caption: caption.trim(),
          pillar: pillar ?? undefined,
          visibility,
          healthDisclaimer: disclaimer,
          selectedAudienceUserIds:
            visibility === "selected_friends" ? selected : undefined,
        },
      },
      {
        onSuccess: () => {
          inval.invalidateFeed();
          showToast({ message: "Beitrag geteilt.", icon: "check" });
          router.back();
        },
        onError: () =>
          showToast({ message: "Beitrag konnte nicht geteilt werden.", icon: "alert-circle" }),
      },
    );
  };

  const topPad = Platform.OS === "web" ? 20 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <View style={[styles.navBar, { paddingTop: topPad + 8, backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Feather name="x" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]}>Neuer Beitrag</Text>
        <Pressable
          onPress={submit}
          disabled={!canSubmit}
          style={[styles.postBtn, { backgroundColor: canSubmit ? c.ink : c.g6 }]}
        >
          <Text style={styles.postBtnTxt}>Teilen</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 18 }}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Teile einen Fortschritt, ein Rezept oder eine Motivation…"
            placeholderTextColor={c.tertiary}
            style={[styles.caption, { backgroundColor: c.surface, color: c.ink, borderColor: c.border }]}
            multiline
            maxLength={2000}
            autoFocus
          />

          {/* Pillar */}
          <View style={{ gap: 10 }}>
            <Text style={[styles.label, { color: c.tertiary }]}>SÄULE (OPTIONAL)</Text>
            <View style={styles.chipRow}>
              {PILLARS.map((p) => {
                const active = pillar === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => { tapFeedback(); setPillar(active ? null : p); }}
                    style={[styles.chip, { borderColor: active ? c.ink : c.border, backgroundColor: active ? c.ink : "transparent" }]}
                  >
                    <Feather name={(PILLAR_ICON[p] ?? "circle") as never} size={12} color={active ? "#fff" : c.secondary} />
                    <Text style={[styles.chipTxt, { color: active ? "#fff" : c.secondary }]}>{PILLAR_LABEL[p]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Visibility */}
          <View style={{ gap: 10 }}>
            <Text style={[styles.label, { color: c.tertiary }]}>SICHTBARKEIT</Text>
            {visOptions.map((opt) => {
              const hint = visibilityHint(opt.id);
              const locked = opt.gated && !canPublic;
              const active = visibility === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    tapFeedback();
                    if (locked) {
                      router.push("/connect-verification" as never);
                      return;
                    }
                    setVisibility(opt.id);
                  }}
                  style={[styles.visRow, { backgroundColor: c.surface, borderColor: active ? c.ink : c.border }]}
                >
                  <Feather name={hint.icon as never} size={16} color={locked ? c.tertiary : c.ink} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.visLabel, { color: locked ? c.tertiary : c.ink }]}>{hint.label}</Text>
                    {opt.id === "friends" ? (
                      <Text style={[styles.visSub, { color: c.tertiary }]}>Standard — nur bestätigte Freunde</Text>
                    ) : null}
                    {locked ? (
                      <Text style={[styles.visSub, { color: c.tertiary }]}>Nur für verifizierte Creator — antippen zum Verifizieren</Text>
                    ) : null}
                  </View>
                  {locked ? (
                    <Feather name="lock" size={14} color={c.tertiary} />
                  ) : active ? (
                    <Feather name="check-circle" size={18} color={c.ink} />
                  ) : (
                    <View style={[styles.radio, { borderColor: c.border }]} />
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Selected friends picker */}
          {visibility === "selected_friends" ? (
            <View style={{ gap: 10 }}>
              <Text style={[styles.label, { color: c.tertiary }]}>AUSGEWÄHLTE FREUNDE</Text>
              {friends.length === 0 ? (
                <Text style={[styles.visSub, { color: c.tertiary }]}>Du hast noch keine Freunde zum Auswählen.</Text>
              ) : (
                <View style={styles.chipRow}>
                  {friends.map((f) => {
                    const active = selected.includes(f.id);
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => { tapFeedback(); toggleSelected(f.id); }}
                        style={[styles.chip, { borderColor: active ? c.ink : c.border, backgroundColor: active ? c.ink : "transparent" }]}
                      >
                        {active ? <Feather name="check" size={12} color="#fff" /> : null}
                        <Text style={[styles.chipTxt, { color: active ? "#fff" : c.secondary }]} numberOfLines={1}>
                          {f.name || f.username || "Freund"}
                        </Text>
                        {f.isVerified ? <VerificationBadge size={12} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          ) : null}

          {/* Health privacy reminder */}
          <View style={[styles.privacyCard, { backgroundColor: c.surfaceSunken }]}>
            <View style={styles.privacyHeader}>
              <Feather name="shield" size={14} color={c.ink} />
              <Text style={[styles.privacyTitle, { color: c.ink }]}>Gesundheit & Privatsphäre</Text>
            </View>
            <Text style={[styles.privacyBody, { color: c.secondary }]}>
              Teile keine sensiblen medizinischen Daten öffentlich. Werte, die du hier teilst, sind für die gewählte Zielgruppe sichtbar.
            </Text>
            <View style={[styles.toggleRow, { borderTopColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.toggleLabel, { color: c.ink }]}>Als persönliche Erfahrung kennzeichnen</Text>
                <Text style={[styles.visSub, { color: c.tertiary }]}>Fügt den Hinweis „kein medizinischer Rat" hinzu</Text>
              </View>
              <Switch
                value={disclaimer}
                onValueChange={(v) => { tapFeedback(); setDisclaimer(v); }}
                trackColor={{ false: c.g6, true: c.ink }}
                thumbColor="#fff"
              />
            </View>
          </View>

          {/* Verification upsell for non-verified */}
          {!canPublic ? (
            <Pressable
              onPress={() => { tapFeedback(); router.push("/connect-verification" as never); }}
              style={[styles.upsell, { borderColor: c.border, backgroundColor: c.surface }]}
            >
              <VerificationBadge size={16} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.upsellTitle, { color: c.ink }]}>Als Creator verifizieren</Text>
                <Text style={[styles.visSub, { color: c.tertiary }]}>Öffentlich posten und mehr Menschen erreichen</Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  navTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  postBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  postBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" },
  caption: {
    minHeight: 120,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    fontFamily: "Inter_400Regular",
    fontSize: 15.5,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: "100%",
  },
  chipTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5, flexShrink: 1 },
  visRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  visLabel: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  visSub: { fontFamily: "Inter_400Regular", fontSize: 11.5, marginTop: 2, lineHeight: 16 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5 },
  privacyCard: { borderRadius: 18, padding: 16, gap: 10 },
  privacyHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  privacyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  privacyBody: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 18 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  toggleLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  upsell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  upsellTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
});
