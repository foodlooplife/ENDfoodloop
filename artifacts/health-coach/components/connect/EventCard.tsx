import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { ConnectEvent } from "@/lib/types";

interface EventCardProps {
  event: ConnectEvent;
  joined: boolean;
  onToggleJoin: () => void;
  saved: boolean;
  onToggleSave: () => void;
  showToast: (msg: string) => void;
}

export function EventCard({ event, joined, onToggleJoin, saved, onToggleSave, showToast }: EventCardProps) {
  const c = useColors();
  const spotsLeft = event.maxParticipants ? event.maxParticipants - event.participantCount : null;
  const nearFull = spotsLeft !== null && spotsLeft <= 5;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      {/* Top gradient placeholder */}
      <View style={[styles.imagePlaceholder, { backgroundColor: c.surfaceSunken }]}>
        <View style={[styles.imagePlaceholderIcon, { backgroundColor: c.ink }]}>
          <Feather name={event.icon as never} size={22} color="#fff" />
        </View>
        <View style={[styles.categoryBadge, { backgroundColor: c.ink }]}>
          <Text style={styles.categoryBadgeTxt}>{event.category}</Text>
        </View>
        {nearFull && (
          <View style={[styles.spotsChip, { backgroundColor: c.surface }]}>
            <Text style={[styles.spotsChipTxt, { color: c.ink }]}>Nur {spotsLeft} Plätze!</Text>
          </View>
        )}
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={[styles.title, { color: c.ink }]}>{event.title}</Text>

        <View style={styles.metaRow}>
          <Feather name="calendar" size={13} color={c.tertiary} />
          <Text style={[styles.meta, { color: c.tertiary }]}>{event.dateLabel}</Text>
        </View>
        <View style={styles.metaRow}>
          <Feather name="map-pin" size={13} color={c.tertiary} />
          <Text style={[styles.meta, { color: c.tertiary }]} numberOfLines={1}>{event.location}</Text>
        </View>
        <View style={styles.metaRow}>
          <Feather name="users" size={13} color={c.tertiary} />
          <Text style={[styles.meta, { color: c.tertiary }]}>
            {event.participantCount}{event.maxParticipants ? ` / ${event.maxParticipants}` : "+"} Teilnehmer
          </Text>
        </View>

        <Text style={[styles.desc, { color: c.secondary }]} numberOfLines={2}>
          {event.description}
        </Text>

        {/* Action row */}
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => {
              tapFeedback();
              onToggleJoin();
              showToast(joined ? "Abmeldung bestätigt." : "Anmeldung bestätigt! Event gespeichert.");
            }}
            style={[
              styles.joinBtn,
              { backgroundColor: joined ? c.surfaceSunken : c.ink },
            ]}
          >
            <Feather name={joined ? "check" : "calendar"} size={14} color={joined ? c.secondary : "#fff"} />
            <Text style={[styles.joinBtnTxt, { color: joined ? c.secondary : "#fff" }]}>
              {joined ? "Angemeldet" : "Anmelden"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              tapFeedback();
              onToggleSave();
              showToast(saved ? "Event nicht mehr gemerkt." : "Event gemerkt.");
            }}
            accessibilityRole="button"
            accessibilityLabel={saved ? "Event nicht mehr merken" : "Event merken"}
            style={[
              styles.iconBtn,
              { backgroundColor: saved ? c.ink : c.surfaceSunken },
            ]}
          >
            <Feather name="bookmark" size={16} color={saved ? "#fff" : c.secondary} />
          </Pressable>

          {event.partnerId && (
            <Pressable
              onPress={() => { tapFeedback(); router.push(`/partner/${event.partnerId}` as never); }}
              style={[styles.iconBtn, { backgroundColor: c.surfaceSunken }]}
            >
              <Feather name="info" size={16} color={c.secondary} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  imagePlaceholder: {
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  imagePlaceholderIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  categoryBadgeTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#fff",
  },
  spotsChip: {
    position: "absolute",
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  spotsChipTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11 },
  content: { padding: 16, gap: 7 },
  title: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.2 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  meta: { fontFamily: "Inter_400Regular", fontSize: 12.5 },
  desc: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18, marginTop: 2 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  joinBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 11, borderRadius: 12 },
  joinBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  iconBtn: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
