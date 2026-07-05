import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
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
import { useColors } from "@/hooks/useColors";
import { timeAgo } from "@/lib/connectFormat";

export interface LocalComment {
  id: string;
  authorName: string;
  content: string;
  createdAt: string;
}

/**
 * Comment sheet. The backend has no comment-list endpoint (only create), so
 * newly added comments are shown optimistically from local state; the parent
 * persists them via `useAddCommunityComment`.
 */
export function ConnectComments({
  visible,
  onClose,
  comments,
  onAdd,
  submitting,
}: {
  visible: boolean;
  onClose: () => void;
  comments: LocalComment[];
  onAdd: (content: string) => void;
  submitting?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    tapFeedback();
    onAdd(trimmed);
    setText("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, 16) }]}
        >
          <View style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: c.g6 }]} />
          </View>
          <View style={styles.header}>
            <Text style={[styles.title, { color: c.ink }]}>Kommentare</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={c.tertiary} />
            </Pressable>
          </View>

          <ScrollView
            style={{ maxHeight: 360 }}
            contentContainerStyle={{ padding: 16, gap: 14 }}
            keyboardShouldPersistTaps="handled"
          >
            {comments.length === 0 ? (
              <View style={{ alignItems: "center", paddingVertical: 28, gap: 8 }}>
                <Feather name="message-circle" size={22} color={c.tertiary} />
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary }}>
                  Noch keine Kommentare. Sei die erste Person.
                </Text>
              </View>
            ) : (
              comments.map((cm) => (
                <View key={cm.id} style={styles.commentRow}>
                  <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
                    <Text style={[styles.avatarTxt, { color: c.ink }]}>
                      {cm.authorName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.commentAuthor, { color: c.ink }]}>
                      {cm.authorName} <Text style={{ color: c.tertiary, fontFamily: "Inter_400Regular" }}>· {timeAgo(cm.createdAt)}</Text>
                    </Text>
                    <Text style={[styles.commentBody, { color: c.secondary }]}>{cm.content}</Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>

          <View style={[styles.inputRow, { borderTopColor: c.border }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Kommentar hinzufügen…"
              placeholderTextColor={c.tertiary}
              style={[styles.input, { backgroundColor: c.surfaceSunken, color: c.ink }]}
              multiline
              maxLength={1000}
            />
            <Pressable
              onPress={submit}
              disabled={!text.trim() || submitting}
              style={[styles.sendBtn, { backgroundColor: text.trim() && !submitting ? c.ink : c.g6 }]}
            >
              <Feather name="arrow-up" size={18} color="#fff" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.38)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  handleArea: { alignItems: "center", paddingTop: 12, paddingBottom: 4 },
  handle: { width: 36, height: 4, borderRadius: 2 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.3 },
  commentRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 13 },
  commentAuthor: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  commentBody: { fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    maxHeight: 100,
  },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
