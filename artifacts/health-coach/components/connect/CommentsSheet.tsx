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
import type { ConnectComment } from "@/lib/types";

const DEMO_COMMENTS: ConnectComment[] = [
  { id: "dc-1", authorName: "Mira S.", initial: "M", text: "Mega! Ich kenn das Gefühl — nach einer guten Session ist der Score immer besser.", timeAgo: "vor 1 Std" },
  { id: "dc-2", authorName: "Jonas K.", initial: "J", text: "Weiter so! Recovery ist unterschätzt.", timeAgo: "vor 45 Min" },
  { id: "dc-3", authorName: "Lea M.", initial: "L", text: "Wie lange bist du schon dabei?", timeAgo: "vor 20 Min" },
];

interface CommentsSheetProps {
  visible: boolean;
  onClose: () => void;
  postId: string;
  extraComments: ConnectComment[];
  onAddComment: (text: string) => void;
  authorName: string;
}

export function CommentsSheet({
  visible,
  onClose,
  extraComments,
  onAddComment,
  authorName,
}: CommentsSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");

  const allComments = [...DEMO_COMMENTS, ...extraComments];

  const handleSubmit = () => {
    const t = text.trim();
    if (!t) return;
    tapFeedback();
    onAddComment(t);
    setText("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.container}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: c.surface, paddingBottom: insets.bottom + 16 },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <Text style={[styles.headerTitle, { color: c.ink }]}>Kommentare</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, gap: 16 }}>
            {allComments.map((cm) => (
              <View key={cm.id} style={styles.commentRow}>
                <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
                  <Text style={[styles.avatarTxt, { color: c.ink }]}>{cm.initial}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.commentHead}>
                    <Text style={[styles.commentAuthor, { color: c.ink }]}>{cm.authorName}</Text>
                    <Text style={[styles.commentTime, { color: c.tertiary }]}>{cm.timeAgo}</Text>
                  </View>
                  <Text style={[styles.commentText, { color: c.secondary }]}>{cm.text}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={[styles.inputRow, { borderTopColor: c.border }]}>
            <View style={[styles.inputWrap, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={`Antworte ${authorName} …`}
                placeholderTextColor={c.tertiary}
                style={[styles.input, { color: c.ink }]}
                multiline
                maxLength={200}
                returnKeyType="send"
                onSubmitEditing={handleSubmit}
              />
            </View>
            <Pressable
              onPress={handleSubmit}
              disabled={!text.trim()}
              style={[styles.sendBtn, { backgroundColor: text.trim() ? c.ink : c.surfaceSunken }]}
            >
              <Feather name="send" size={15} color={text.trim() ? "#fff" : c.tertiary} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  container: { justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 10 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  commentRow: { flexDirection: "row", gap: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 13 },
  commentHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 },
  commentAuthor: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  commentTime: { fontFamily: "Inter_400Regular", fontSize: 11 },
  commentText: { fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 19 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  inputWrap: { flex: 1, paddingHorizontal: 14, paddingVertical: 10, minHeight: 40 },
  input: { fontFamily: "Inter_400Regular", fontSize: 14, maxHeight: 80 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
