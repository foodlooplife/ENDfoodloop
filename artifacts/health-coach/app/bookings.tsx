import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useStableGetToken } from "@/hooks/useStableGetToken";
import {
  cancelBooking,
  fetchBookings,
  type ServerBooking,
} from "@/lib/connectClient";
import { tapFeedback } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";

type Section = "upcoming" | "past";

function formatDate(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function statusLabel(status: ServerBooking["status"]): string {
  switch (status) {
    case "pending":
      return "Ausstehend";
    case "confirmed":
      return "Bestätigt";
    case "cancelled":
      return "Storniert";
    case "completed":
      return "Abgeschlossen";
  }
}

export default function BookingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const getToken = useStableGetToken();
  const { bookings: localBookings, cancelBooking: localCancel } = useFoodLoop();

  const [serverBookings, setServerBookings] = useState<ServerBooking[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>("upcoming");
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const topPad = Platform.OS === "web" ? 20 : insets.top;

  const loadBookings = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    const result = await fetchBookings(token);
    setServerBookings(result);
    setLoading(false);
  }, [getToken]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadBookings();
    setRefreshing(false);
  }, [loadBookings]);

  const handleCancel = useCallback(
    async (bookingId: string) => {
      tapFeedback();
      setCancellingId(bookingId);
      const token = await getToken();
      if (token) {
        // Authenticated: cancel on server and reflect update in state
        const updated = await cancelBooking(token, bookingId);
        if (updated) {
          setServerBookings((prev) =>
            prev
              ? prev.map((b) => (b.id === bookingId ? updated : b))
              : prev,
          );
        }
      } else {
        // Demo mode: cancel only in local context store
        localCancel(bookingId);
        // Reflect change in the displayed server-shape list
        setServerBookings((prev) =>
          prev
            ? prev.map((b) =>
                b.id === bookingId ? { ...b, status: "cancelled" as const } : b,
              )
            : prev,
        );
      }
      setCancellingId(null);
    },
    [getToken, localCancel],
  );

  const today = new Date().toISOString().split("T")[0];

  const displayBookings: ServerBooking[] = serverBookings ?? localBookings.map((b) => ({
    id: b.id,
    partnerId: b.partnerId,
    partnerName: b.partner,
    sessionDate: b.dateISO,
    sessionTime: b.time,
    sessionType: b.sessionTitle,
    status: "confirmed" as const,
    notes: null,
    confirmationCode: b.id.slice(0, 8).toUpperCase(),
    createdAt: new Date(b.createdAt).toISOString(),
    updatedAt: new Date(b.createdAt).toISOString(),
  }));

  const upcoming = displayBookings.filter(
    (b) => b.sessionDate >= today && b.status !== "cancelled",
  );
  const past = displayBookings.filter(
    (b) => b.sessionDate < today || b.status === "cancelled",
  );

  const shown = activeSection === "upcoming" ? upcoming : past;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.ink} />
        }
      >
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
        </Pressable>

        <Text style={[styles.title, { color: c.ink }]}>Meine Buchungen</Text>

        <View style={{ marginBottom: 14 }}>
          <ScoreConnectionBadge neutral text="Gebuchte Sessions kannst du danach im jeweiligen Pillar verfolgen" />
        </View>

        {/* Section toggle */}
        <View style={[styles.toggle, { backgroundColor: c.surfaceSunken }]}>
          {(["upcoming", "past"] as Section[]).map((s) => (
            <Pressable
              key={s}
              onPress={() => { tapFeedback(); setActiveSection(s); }}
              style={[
                styles.toggleBtn,
                activeSection === s && { backgroundColor: c.ink },
              ]}
            >
              <Text
                style={[
                  styles.toggleTxt,
                  { color: activeSection === s ? "#fff" : c.secondary },
                ]}
              >
                {s === "upcoming" ? `Anstehend (${upcoming.length})` : `Vergangen (${past.length})`}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={c.ink} />
          </View>
        ) : shown.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Feather name="calendar" size={32} color={c.tertiary} />
            <Text style={[styles.emptyTitle, { color: c.ink }]}>
              {activeSection === "upcoming" ? "Keine anstehenden Buchungen" : "Keine vergangenen Buchungen"}
            </Text>
            <Text style={[styles.emptySub, { color: c.secondary }]}>
              {activeSection === "upcoming"
                ? "Finde passende Partner im Connect-Tab."
                : "Deine abgeschlossenen Sessions erscheinen hier."}
            </Text>
            {activeSection === "upcoming" && (
              <Pressable
                onPress={() => { tapFeedback(); router.dismissTo("/(tabs)/discover" as never); }}
                style={[styles.ctaBtn, { backgroundColor: c.ink }]}
              >
                <Text style={styles.ctaBtnTxt}>Zu Connect</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={{ gap: 12, marginTop: 8 }}>
            {shown.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                c={c}
                cancelling={cancellingId === booking.id}
                onCancel={handleCancel}
              />
            ))}
          </View>
        )}

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>
    </View>
  );
}

function BookingCard({
  booking,
  c,
  cancelling,
  onCancel,
}: {
  booking: ServerBooking;
  c: ReturnType<typeof useColors>;
  cancelling: boolean;
  onCancel: (id: string) => void;
}) {
  const today = new Date().toISOString().split("T")[0];
  const isPast = booking.sessionDate < today;
  const canCancel =
    !isPast &&
    booking.status !== "cancelled" &&
    booking.status !== "completed";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderRadius: c.radiusLg,
          opacity: booking.status === "cancelled" ? 0.55 : 1,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: c.ink }]} numberOfLines={1}>
            {booking.sessionType}
          </Text>
          <Text style={[styles.cardPartner, { color: c.secondary }]}>
            {booking.partnerName}
          </Text>
        </View>
        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor:
                booking.status === "confirmed"
                  ? c.ink
                  : booking.status === "cancelled"
                    ? c.tertiary
                    : c.surfaceSunken,
            },
          ]}
        >
          <Text
            style={[
              styles.statusTxt,
              {
                color:
                  booking.status === "confirmed"
                    ? "#fff"
                    : booking.status === "cancelled"
                      ? "#fff"
                      : c.secondary,
              },
            ]}
          >
            {statusLabel(booking.status)}
          </Text>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: c.border }]} />

      <View style={{ gap: 8 }}>
        <Row icon="calendar" value={formatDate(booking.sessionDate)} c={c} />
        <Row icon="clock" value={booking.sessionTime} c={c} />
        <Row
          icon="hash"
          value={`Code: ${booking.confirmationCode}`}
          c={c}
        />
      </View>

      {canCancel && (
        <Pressable
          onPress={() => onCancel(booking.id)}
          disabled={cancelling}
          style={[styles.cancelBtn, { borderColor: c.border }]}
        >
          {cancelling ? (
            <ActivityIndicator size="small" color={c.secondary} />
          ) : (
            <Text style={[styles.cancelTxt, { color: c.secondary }]}>
              Stornieren
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

function Row({
  icon,
  value,
  c,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  value: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.row}>
      <Feather name={icon} size={14} color={c.tertiary} />
      <Text style={[styles.rowTxt, { color: c.ink }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginBottom: 14,
    marginLeft: -6,
  },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    letterSpacing: -0.5,
    marginBottom: 18,
  },
  toggle: {
    flexDirection: "row",
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
  },
  toggleTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  center: { paddingVertical: 60, alignItems: "center" },
  emptyWrap: { alignItems: "center", paddingTop: 48, paddingHorizontal: 10 },
  emptyTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    marginTop: 16,
    textAlign: "center",
  },
  emptySub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 8,
  },
  ctaBtn: { marginTop: 20, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14 },
  ctaBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14.5, color: "#fff" },
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 12 },
  cardTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  cardPartner: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusTxt: { fontFamily: "Inter_600SemiBold", fontSize: 11.5 },
  divider: { height: StyleSheet.hairlineWidth, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTxt: { fontFamily: "Inter_400Regular", fontSize: 13.5 },
  cancelBtn: {
    marginTop: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
  },
  cancelTxt: { fontFamily: "Inter_500Medium", fontSize: 13.5 },
});
