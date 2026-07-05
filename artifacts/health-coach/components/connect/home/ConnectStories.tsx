import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useCreateConnectStory,
  useGetMe,
  useListConnectStories,
  useRequestUploadUrl,
  type ConnectStoryItem,
} from "@workspace/api-client-react";

import { showToast } from "@/components/StatusToast";
import { tapFeedback } from "@/components/ui";
import { timeAgo } from "@/lib/connectFormat";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";
import { useStableGetToken } from "@/hooks/useStableGetToken";

const API_BASE = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

function absoluteUrl(mediaUrl: string): string {
  if (mediaUrl.startsWith("http")) return mediaUrl;
  return `${API_BASE}${mediaUrl.startsWith("/") ? "" : "/"}${mediaUrl}`;
}

/** Renders an authenticated storage image via a bearer header. */
function AuthedImage({ mediaUrl, style }: { mediaUrl: string; style: object }) {
  const getToken = useStableGetToken();
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getToken().then((t) => alive && setToken(t)).catch(() => {});
    return () => { alive = false; };
  }, [getToken]);
  const source = useMemo(
    () => ({ uri: absoluteUrl(mediaUrl), headers: token ? { Authorization: `Bearer ${token}` } : undefined }),
    [mediaUrl, token],
  );
  return <Image source={source} style={style} resizeMode="cover" />;
}

type Group = { userId: string; name: string; stories: ConnectStoryItem[] };

export function ConnectStories() {
  const c = useColors();
  const inval = useConnectInvalidate();
  const me = useGetMe();
  const storiesQ = useListConnectStories();
  const requestUpload = useRequestUploadUrl();
  const createStory = useCreateConnectStory();
  const getToken = useStableGetToken();

  const [viewer, setViewer] = useState<Group | null>(null);
  const [uploading, setUploading] = useState(false);

  const groups = useMemo<Group[]>(() => {
    const stories = storiesQ.data?.stories ?? [];
    const byUser = new Map<string, Group>();
    for (const s of stories) {
      const g = byUser.get(s.userId);
      if (g) g.stories.push(s);
      else byUser.set(s.userId, { userId: s.userId, name: s.authorName || "Freund", stories: [s] });
    }
    return Array.from(byUser.values());
  }, [storiesQ.data]);

  const createNewStory = async () => {
    tapFeedback();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast({ message: "Kein Zugriff auf Fotos.", icon: "alert-circle" });
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setUploading(true);

      const contentType = asset.mimeType ?? "image/jpeg";
      const blob = await (await fetch(asset.uri)).blob();
      const upload = await requestUpload.mutateAsync({
        data: { name: asset.fileName ?? `story-${Date.now()}.jpg`, size: asset.fileSize ?? blob.size, contentType },
      });
      const token = await getToken();
      const put = await fetch(upload.uploadURL, {
        method: "PUT",
        headers: { "Content-Type": contentType, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: blob,
      });
      if (!put.ok) throw new Error("upload failed");

      await createStory.mutateAsync({ data: { mediaUrl: `/api/storage/objects/${upload.objectPath}` } });
      inval.invalidateStories();
      showToast({ message: "Story geteilt.", icon: "check" });
    } catch {
      showToast({ message: "Story konnte nicht geteilt werden.", icon: "alert-circle" });
    } finally {
      setUploading(false);
    }
  };

  const myInitial = (me.data?.name || me.data?.username || "?").charAt(0).toUpperCase();

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {/* Create tile */}
        <Pressable onPress={createNewStory} style={styles.item} disabled={uploading}>
          <View style={[styles.ring, { borderColor: c.border, borderStyle: "dashed" }]}>
            <View style={[styles.avatar, { backgroundColor: c.surfaceSunken }]}>
              {uploading ? (
                <ActivityIndicator size="small" color={c.ink} />
              ) : (
                <Feather name="plus" size={20} color={c.ink} />
              )}
            </View>
          </View>
          <Text style={[styles.name, { color: c.secondary }]} numberOfLines={1}>Deine Story</Text>
        </Pressable>

        {groups.map((g) => {
          const isMe = g.userId === me.data?.id;
          const initial = (g.name || "?").charAt(0).toUpperCase();
          return (
            <Pressable
              key={g.userId}
              onPress={() => { tapFeedback(); setViewer(g); }}
              style={styles.item}
            >
              <View style={[styles.ring, { borderColor: c.ink }]}>
                <View style={[styles.avatar, { backgroundColor: c.ink }]}>
                  <Text style={styles.avatarTxt}>{isMe ? myInitial : initial}</Text>
                </View>
              </View>
              <Text style={[styles.name, { color: c.secondary }]} numberOfLines={1}>
                {isMe ? "Du" : g.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <StoryViewer group={viewer} onClose={() => setViewer(null)} />
    </>
  );
}

function StoryViewer({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [idx, setIdx] = useState(0);

  useEffect(() => { setIdx(0); }, [group?.userId]);

  if (!group) return null;
  const story = group.stories[idx];
  if (!story) return null;

  const next = () => {
    if (idx < group.stories.length - 1) setIdx((i) => i + 1);
    else onClose();
  };
  const prev = () => setIdx((i) => Math.max(0, i - 1));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewerRoot}>
        {/* Progress segments */}
        <View style={[styles.segments, { top: insets.top + 10 }]}>
          {group.stories.map((s, i) => (
            <View key={s.id} style={styles.segmentTrack}>
              <View style={[styles.segmentFill, { width: i <= idx ? "100%" : "0%" }]} />
            </View>
          ))}
        </View>

        {/* Header */}
        <View style={[styles.viewerHeader, { top: insets.top + 24 }]}>
          <View style={styles.viewerAvatar}>
            <Text style={styles.viewerAvatarTxt}>{(group.name || "?").charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.viewerName}>{group.name}</Text>
            <Text style={styles.viewerTime}>{timeAgo(story.createdAt)}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={24} color="#fff" />
          </Pressable>
        </View>

        <AuthedImage mediaUrl={story.mediaUrl} style={styles.viewerImage} />

        {story.caption ? (
          <View style={[styles.captionWrap, { bottom: insets.bottom + 40 }]}>
            <Text style={styles.captionTxt}>{story.caption}</Text>
          </View>
        ) : null}

        {/* Tap zones */}
        <Pressable style={styles.tapLeft} onPress={prev} />
        <Pressable style={styles.tapRight} onPress={next} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { gap: 14, paddingHorizontal: 20, paddingVertical: 4 },
  item: { alignItems: "center", gap: 6, width: 68 },
  ring: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    padding: 2,
  },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff" },
  name: { fontFamily: "Inter_500Medium", fontSize: 11.5, maxWidth: 66, textAlign: "center" },

  viewerRoot: { flex: 1, backgroundColor: "#000" },
  segments: { position: "absolute", left: 12, right: 12, flexDirection: "row", gap: 4, zIndex: 5 },
  segmentTrack: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)", overflow: "hidden" },
  segmentFill: { height: "100%", backgroundColor: "#fff" },
  viewerHeader: { position: "absolute", left: 14, right: 14, flexDirection: "row", alignItems: "center", gap: 10, zIndex: 5 },
  viewerAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  viewerAvatarTxt: { fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" },
  viewerName: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" },
  viewerTime: { fontFamily: "Inter_400Regular", fontSize: 11.5, color: "rgba(255,255,255,0.7)" },
  viewerImage: { flex: 1, width: "100%" },
  captionWrap: { position: "absolute", left: 20, right: 20, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 14, padding: 14 },
  captionTxt: { fontFamily: "Inter_500Medium", fontSize: 14.5, color: "#fff", lineHeight: 21 },
  tapLeft: { position: "absolute", left: 0, top: 90, bottom: 90, width: "35%" },
  tapRight: { position: "absolute", right: 0, top: 90, bottom: 90, width: "35%" },
});
