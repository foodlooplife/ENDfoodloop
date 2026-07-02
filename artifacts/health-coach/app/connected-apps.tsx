import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  getGetHealthImportSummaryQueryKey,
  useGetHealthImportSummary,
  type HealthImportSummary,
  type HealthProvider,
} from "@workspace/api-client-react";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  getCalendarPermissionStatus,
  requestCalendarPermission,
  type CalendarPermissionStatus,
} from "@/lib/calendar";
import {
  useConnectedHealth,
  type ConnectOutcome,
  type NativeConnectionState,
} from "@/hooks/useConnectedHealth";
import { useWearableConnect, type WearableConnectionState, type WearableSyncState } from "@/hooks/useWearableConnect";
import {
  HEALTH_DATA_TYPES,
  openNativeHealthSettings,
  type HealthMetricKey,
  type NativeHealthAvailability,
} from "@/lib/nativeHealth";
import { metricLabel } from "@/lib/wearableProviders";

function labelFor(key: HealthMetricKey): string {
  return HEALTH_DATA_TYPES.find((t) => t.key === key)?.label ?? key;
}

function relativeSync(iso: string | null): string {
  if (!iso) return "Noch nie synchronisiert";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unbekannt";
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "Gerade eben synchronisiert";
  if (mins < 60) return `Vor ${mins} Min synchronisiert`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Vor ${hrs} Std synchronisiert`;
  return `Synchronisiert am ${d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })}`;
}

function unavailableMessage(reason: NativeHealthAvailability["reason"]): string {
  switch (reason) {
    case "web":
      return "Health-Synchronisierung ist nur in der iOS-/Android-App verfügbar, nicht im Web-Vorschaumodus.";
    case "expo_go":
      return "Native Health-Daten benötigen einen Entwicklungs- oder Store-Build. In Expo Go sind sie nicht verfügbar.";
    case "unsupported_platform":
      return "Diese Plattform unterstützt keine native Health-Synchronisierung.";
    case "module_missing":
      return "Das native Health-Modul ist in diesem Build nicht verknüpft.";
    default:
      return "Native Health-Daten sind derzeit nicht verfügbar.";
  }
}

export default function ConnectedAppsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const health = useConnectedHealth();
  const wearable = useWearableConnect();
  const { syncStates, clearSyncState } = wearable;

  // Per-provider import summary: last sync, sample count and the canonical
  // metric types actually imported. Only fetched once signed in.
  const importSummary = useGetHealthImportSummary({
    query: {
      enabled: health.signedIn,
      queryKey: getGetHealthImportSummaryQueryKey(),
      retry: false,
    },
  });
  const summaryByProvider = React.useMemo(() => {
    const map = new Map<HealthProvider, HealthImportSummary>();
    for (const s of importSummary.data ?? []) map.set(s.provider, s);
    return map;
  }, [importSummary.data]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  // ---------- Native provider handlers ----------

  const showNativeOutcome = (name: string, o: ConnectOutcome) => {
    if (!o.ok) {
      if (o.reason === "signed_out") {
        Alert.alert("Anmeldung nötig", "Melde dich an, um Health-Apps zu verbinden.");
        return;
      }
      if (o.reason === "no_data") {
        Alert.alert(
          `${name} verbunden`,
          "Es wurden noch keine Daten gefunden. Sobald deine Health-App Werte enthält, erscheinen sie beim nächsten Sync.",
        );
        return;
      }
      Alert.alert(name, unavailableMessage(o.reason as NativeHealthAvailability["reason"]));
      return;
    }
    const present = o.presentTypes.map(labelFor).join(", ") || "—";
    const missing = o.missingTypes.map(labelFor).join(", ");
    Alert.alert(
      `${name}: Baseline erstellt`,
      `${o.imported} Messwerte importiert.\n\nErkannte Datentypen: ${present}` +
        (missing ? `\n\nNoch keine Daten für: ${missing}` : ""),
    );
  };

  const onNativeConnect = async (conn: NativeConnectionState) => {
    tapFeedback();
    const o = await health.connect(conn.provider);
    showNativeOutcome(conn.name, o);
  };

  const onNativeSync = async (conn: NativeConnectionState) => {
    tapFeedback();
    const o = await health.sync(conn.provider);
    showNativeOutcome(conn.name, o);
  };

  const onNativeDisconnect = (conn: NativeConnectionState) => {
    Alert.alert(
      `${conn.name} trennen?`,
      "Die Verbindung wird getrennt. Bereits importierte Daten bleiben erhalten (separat löschbar).",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Trennen",
          style: "destructive",
          onPress: () => void health.disconnect(conn.provider),
        },
      ],
    );
  };

  const onNativeDelete = (conn: NativeConnectionState) => {
    Alert.alert(
      "Importierte Daten löschen?",
      `Alle von ${conn.name} importierten Messwerte werden dauerhaft gelöscht und dein Score neu berechnet. Dies kann nicht rückgängig gemacht werden.`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Endgültig löschen",
          style: "destructive",
          onPress: () => void health.deleteData(conn.provider),
        },
      ],
    );
  };

  const onManage = async () => {
    tapFeedback();
    const ok = await openNativeHealthSettings();
    if (!ok) {
      Alert.alert(
        "Berechtigungen verwalten",
        "Öffne die Einstellungen deines Geräts, um die Health-Berechtigungen von FoodLoop zu ändern.",
      );
    }
  };

  // ---------- Wearable handlers ----------
  // Errors are surfaced inline on the WearableCard — no Alert dialogs for sync.

  const onWearableConnect = async (conn: WearableConnectionState) => {
    tapFeedback();
    const o = await wearable.connect(conn.provider);
    // "browser_cancelled" and "signed_out" still warrant a brief notification.
    if (!o.ok && o.reason === "signed_out") {
      Alert.alert("Anmeldung nötig", "Melde dich an, um Wearables zu verbinden.");
    }
    // Demo-mode success: user might not see server success page, confirm inline.
    if (o.ok && o.demoMode) {
      Alert.alert(
        `${conn.name} verbunden (Demo)`,
        `Die Verbindung wurde mit synthetischen Demo-Daten simuliert. In der Live-App öffnet sich der echte ${conn.name}-Login.`,
      );
    }
  };

  const onWearableSync = async (conn: WearableConnectionState) => {
    tapFeedback();
    // Outcome state is tracked in syncStates; WearableCard renders it inline.
    await wearable.sync(conn.provider);
  };

  const onWearableDisconnect = (conn: WearableConnectionState) => {
    Alert.alert(
      `${conn.name} trennen?`,
      "Die Verbindung wird getrennt. Bereits importierte Daten bleiben erhalten (separat löschbar).",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Trennen",
          style: "destructive",
          onPress: () => void wearable.disconnect(conn.provider),
        },
      ],
    );
  };

  const onWearableDelete = (conn: WearableConnectionState) => {
    Alert.alert(
      "Importierte Daten löschen?",
      `Alle von ${conn.name} importierten Messwerte werden dauerhaft gelöscht und dein Score neu berechnet. Dies kann nicht rückgängig gemacht werden.`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Endgültig löschen",
          style: "destructive",
          onPress: () => void wearable.deleteData(conn.provider),
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 14 }}
        >
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>Profil</Text>
        </Pressable>

        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Apps & Geräte
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Verbinde Health-Apps und Wearables. FoodLoop liest passiv mit, normalisiert deine Werte
          und berechnet daraus deinen Biological Score.
        </Text>

        {!health.signedIn ? (
          <Banner
            icon="user"
            text="Melde dich an, um echte Health-Daten zu verbinden und zu synchronisieren."
          />
        ) : !health.availability.available ? (
          <Banner icon="info" text={unavailableMessage(health.availability.reason)} />
        ) : null}

        {/* Native health sources — only the platform-native provider is shown.
            On iOS this is Apple Health; on Android it is Health Connect. On web
            or Expo Go no card appears (covered by the banner above). */}
        <SectionLabel
          icon="heart"
          title="Health-Apps"
          subtitle={
            health.availability.provider === "apple_health"
              ? "Apple Health (iOS)"
              : health.availability.provider === "google_health_connect"
                ? "Google Health Connect (Android)"
                : "Apple Health & Google Health Connect"
          }
        />
        {health.loading ? (
          <View style={{ paddingVertical: 24, alignItems: "center" }}>
            <ActivityIndicator color={c.ink} />
          </View>
        ) : health.connections.length === 0 ? (
          <Banner icon="info" text="Auf dieser Plattform ist keine native Health-Synchronisierung verfügbar." />
        ) : (
          <View style={{ gap: 12 }}>
            {health.connections.map((conn) => (
              <NativeConnectionCard
                key={conn.provider}
                conn={conn}
                summary={summaryByProvider.get(conn.provider)}
                busy={health.busyProvider === conn.provider}
                disabled={!health.signedIn}
                onConnect={() => onNativeConnect(conn)}
                onSync={() => onNativeSync(conn)}
                onDisconnect={() => onNativeDisconnect(conn)}
                onDelete={() => onNativeDelete(conn)}
                onManage={onManage}
              />
            ))}
          </View>
        )}

        {/* Wearables */}
        <SectionLabel
          icon="watch"
          title="Wearables"
          subtitle="Direkte Geräte-Anbindung via OAuth"
        />
        {wearable.loading ? (
          <View style={{ paddingVertical: 24, alignItems: "center" }}>
            <ActivityIndicator color={c.ink} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {wearable.connections.map((conn) => (
              <WearableCard
                key={conn.provider}
                conn={conn}
                summary={summaryByProvider.get(conn.provider)}
                busy={wearable.busyProvider === conn.provider}
                syncState={syncStates[conn.provider] ?? null}
                disabled={!health.signedIn}
                onConnect={() => onWearableConnect(conn)}
                onSync={() => onWearableSync(conn)}
                onDisconnect={() => onWearableDisconnect(conn)}
                onDelete={() => onWearableDelete(conn)}
                onClearSyncState={() => clearSyncState(conn.provider)}
              />
            ))}
          </View>
        )}

        {/* Calendar — functional device-calendar integration */}
        <SectionLabel
          icon="calendar"
          title="Kalender"
          subtitle="Buchungen & Tagesablauf-Fenster in deinen Gerätekalender übernehmen"
        />
        <CalendarSourceCard />

        {/* Other categories */}
        <SectionLabel icon="grid" title="Weitere Quellen" subtitle="Geplante Integrationen" />
        <View style={{ gap: 10 }}>
          {OTHER_CATEGORIES.map((cat) => (
            <PlaceholderRow
              key={cat.id}
              icon={cat.icon}
              name={cat.name}
              note={cat.note}
              onPress={
                cat.id === "labs"
                  ? () => router.push("/lab-timeline")
                  : cat.id === "partners"
                  ? () => router.push("/(tabs)/discover" as any)
                  : undefined
              }
            />
          ))}
        </View>

        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 12,
            color: c.tertiary,
            marginTop: 22,
            lineHeight: 18,
          }}
        >
          FoodLoop importiert ausschließlich Werte, die du freigibst. Du kannst Berechtigungen
          jederzeit in den Einstellungen ändern oder importierte Daten löschen.
        </Text>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Native connection card (Apple Health / Google Health Connect)
// ---------------------------------------------------------------------------

function NativeConnectionCard({
  conn,
  summary,
  busy,
  disabled,
  onConnect,
  onSync,
  onDisconnect,
  onDelete,
  onManage,
}: {
  conn: NativeConnectionState;
  summary?: HealthImportSummary;
  busy: boolean;
  disabled: boolean;
  onConnect: () => void;
  onSync: () => void;
  onDisconnect: () => void;
  onDelete: () => void;
  onManage: () => void;
}) {
  const c = useColors();
  const granted = conn.grantedPermissions;

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.iconBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name={conn.provider === "apple_health" ? "heart" : "activity"} size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{conn.name}</Text>
          <StatusDot connected={conn.connected} />
        </View>
        {busy ? <ActivityIndicator color={c.ink} /> : null}
      </View>

      {conn.connected ? (
        <>
          <View style={{ marginTop: 14, gap: 8 }}>
            <InfoLine icon="refresh-cw" text={relativeSync(conn.lastSyncAt)} />
            <InfoLine
              icon="lock"
              text={
                granted.length
                  ? `${granted.length} Datentypen freigegeben`
                  : "Berechtigungsstatus unbekannt"
              }
            />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
            {HEALTH_DATA_TYPES.map((t) => {
              const on = granted.includes(t.key);
              return (
                <MetricChip key={t.key} label={t.label} active={on} />
              );
            })}
          </View>
          <ImportedDataSection provider={conn.provider} summary={summary} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
            <ActionButton icon="refresh-cw" label="Jetzt syncen" primary onPress={onSync} disabled={busy} />
            <ActionButton icon="sliders" label="Berechtigungen" onPress={onManage} disabled={busy} />
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <ActionButton icon="x-circle" label="Trennen" onPress={onDisconnect} disabled={busy} />
            <ActionButton icon="trash-2" label="Daten löschen" onPress={onDelete} disabled={busy} />
          </View>
        </>
      ) : (
        <ConnectButton disabled={disabled || busy} busy={busy} onPress={onConnect} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Wearable connection card (Oura, WHOOP, Garmin, Fitbit, Strava)
// ---------------------------------------------------------------------------

function WearableCard({
  conn,
  summary,
  busy,
  syncState,
  disabled,
  onConnect,
  onSync,
  onDisconnect,
  onDelete,
  onClearSyncState,
}: {
  conn: WearableConnectionState;
  summary?: HealthImportSummary;
  busy: boolean;
  syncState: WearableSyncState | null;
  disabled: boolean;
  onConnect: () => void;
  onSync: () => void;
  onDisconnect: () => void;
  onDelete: () => void;
  onClearSyncState: () => void;
}) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const perms = conn.grantedPermissions;
  const expired = conn.status === "expired";

  const phase = syncState?.phase ?? "idle";
  const syncing = busy && phase === "syncing";

  // Pulsing opacity animation for the "Synchronisiert..." row.
  const pulseOpacity = useSharedValue(1);
  useEffect(() => {
    if (syncing && !reducedMotion) {
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.4, { duration: 600 }),
          withTiming(1, { duration: 600 }),
        ),
        -1,
        false,
      );
    } else {
      pulseOpacity.value = withTiming(1, { duration: 200 });
    }
  }, [syncing, reducedMotion, pulseOpacity]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulseOpacity.value }));

  // "Gerade eben" label: use optimistic local timestamp for up to 5 min, then
  // fall back to server-provided lastSyncAt once the query refreshes.
  function syncTimeLabel(): string {
    if (phase === "success" && syncState?.justSyncedAt) {
      const mins = Math.round((Date.now() - syncState.justSyncedAt) / 60000);
      if (mins < 1) return "Gerade eben synchronisiert";
      if (mins < 5) return `Vor ${mins} Min synchronisiert`;
    }
    return relativeSync(conn.lastSyncAt);
  }

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      {/* Title row */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.iconBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name="watch" size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{conn.name}</Text>
          {conn.connected ? (
            <StatusDot connected />
          ) : expired ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
              <Feather name="alert-triangle" size={12} color={c.ink} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink }}>
                Verbindung abgelaufen
              </Text>
            </View>
          ) : (
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
              {conn.tagline}
            </Text>
          )}
        </View>
        {busy && <ActivityIndicator color={c.ink} size="small" />}
      </View>

      {/* ── Inline sync progress strip ──────────────────────────────── */}
      {syncing && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(180)}
          exiting={reducedMotion ? undefined : FadeOut.duration(180)}
          style={[styles.syncStrip, { backgroundColor: c.surfaceSunken }]}
        >
          <Animated.View style={[{ flexDirection: "row", alignItems: "center", gap: 8 }, pulseStyle]}>
            <ActivityIndicator size="small" color={c.secondary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
              Synchronisiert Daten …
            </Text>
          </Animated.View>
        </Animated.View>
      )}

      {/* ── Inline error strip ──────────────────────────────────────── */}
      {!busy && phase === "error" && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(200)}
          style={[styles.syncStrip, { backgroundColor: c.surfaceSunken, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
            <Feather name="alert-circle" size={14} color={c.ink} />
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, flex: 1 }}>
              {syncState?.errorReason === "expired"
                ? "Verbindung abgelaufen — bitte erneut verbinden"
                : "Sync fehlgeschlagen"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            {syncState?.errorReason === "expired" ? (
              <Pressable onPress={onConnect} hitSlop={8}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                  Verbinden
                </Text>
              </Pressable>
            ) : (
              <Pressable onPress={onSync} hitSlop={8}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                  Erneut versuchen
                </Text>
              </Pressable>
            )}
            <Pressable onPress={onClearSyncState} hitSlop={8}>
              <Feather name="x" size={14} color={c.tertiary} />
            </Pressable>
          </View>
        </Animated.View>
      )}

      {conn.connected ? (
        <>
          {/* Sync info */}
          <View style={{ marginTop: 14, gap: 8 }}>
            <InfoLine
              icon={phase === "success" ? "check-circle" : "refresh-cw"}
              text={syncing ? "Synchronisiert …" : syncTimeLabel()}
            />
            <InfoLine
              icon="database"
              text={`${perms.length} Datentypen importiert`}
            />
          </View>

          {/* Data type chips — collapsible */}
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 }}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
              Datentypen
            </Text>
            <Feather name={expanded ? "chevron-up" : "chevron-down"} size={13} color={c.tertiary} />
          </Pressable>
          {expanded && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {perms.map((key) => (
                <MetricChip key={key} label={metricLabel(key)} active />
              ))}
            </View>
          )}

          <ImportedDataSection provider={conn.provider} summary={summary} />

          {/* Actions */}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
            <ActionButton icon="refresh-cw" label="Jetzt syncen" primary onPress={onSync} disabled={busy} />
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <ActionButton icon="x-circle" label="Trennen" onPress={onDisconnect} disabled={busy} />
            <ActionButton icon="trash-2" label="Daten löschen" onPress={onDelete} disabled={busy} />
          </View>
        </>
      ) : expired ? (
        <>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 12, lineHeight: 19 }}>
            Verbindung abgelaufen — erneut verbinden, um deine Daten weiter zu synchronisieren.
            Bereits importierte Daten bleiben erhalten.
          </Text>
          <View style={{ marginTop: 12 }}>
            <ConnectButton disabled={disabled || busy} busy={busy} onPress={onConnect} />
          </View>
        </>
      ) : (
        <ConnectButton disabled={disabled || busy} busy={busy} onPress={onConnect} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function importDateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// "Zuletzt importierte Daten" — exactly which canonical metric types were
// imported from a provider, how many samples, and the covered time span.
function ImportedDataSection({
  provider,
  summary,
}: {
  provider: HealthProvider;
  summary?: HealthImportSummary;
}) {
  const c = useColors();
  const router = useRouter();

  if (!summary || summary.sampleCount === 0) return null;

  const span =
    summary.firstSampleAt && summary.lastSampleAt
      ? `${importDateLabel(summary.firstSampleAt)} – ${importDateLabel(summary.lastSampleAt)}`
      : importDateLabel(summary.lastSampleAt);

  return (
    <View
      style={{
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: c.border,
      }}
    >
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 11,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: c.tertiary,
          marginBottom: 10,
        }}
      >
        Zuletzt importierte Daten
      </Text>

      <View style={{ gap: 8 }}>
        <InfoLine
          icon="database"
          text={`${summary.sampleCount.toLocaleString("de-DE")} Messwerte importiert`}
        />
        <InfoLine icon="calendar" text={`Zeitraum ${span}`} />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
        {summary.metricTypes.map((m) => (
          <View
            key={m.metricType}
            style={[styles.chip, { backgroundColor: c.backgroundAlt, borderColor: c.border }]}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>
              {metricLabel(m.metricType)}
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary }}>
              {`  ${m.count.toLocaleString("de-DE")}`}
            </Text>
          </View>
        ))}
      </View>

      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(`/imported-data/${provider}`);
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          marginTop: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
          Alle Messwerte ansehen
        </Text>
        <Feather name="chevron-right" size={15} color={c.ink} />
      </Pressable>
    </View>
  );
}

function StatusDot({ connected }: { connected: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: connected ? c.ink : c.tertiary,
        }}
      />
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
        {connected ? "Verbunden" : "Nicht verbunden"}
      </Text>
    </View>
  );
}

function ConnectButton({
  disabled,
  busy,
  onPress,
}: {
  disabled: boolean;
  busy: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={disabled || busy ? undefined : onPress}
      style={({ pressed }) => [
        styles.connectBtn,
        { backgroundColor: c.ink, opacity: disabled ? 0.4 : pressed ? 0.9 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color="#fff" size="small" />
      ) : (
        <>
          <Feather name="link" size={15} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>Verbinden</Text>
        </>
      )}
    </Pressable>
  );
}

function MetricChip({ label, active }: { label: string; active: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: active ? c.ink : c.backgroundAlt,
          borderColor: active ? c.ink : c.border,
        },
      ]}
    >
      <Text
        style={{
          fontFamily: "Inter_500Medium",
          fontSize: 11,
          color: active ? "#fff" : c.tertiary,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function InfoLine({ icon, text }: { icon: React.ComponentProps<typeof Feather>["name"]; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Feather name={icon} size={13} color={c.tertiary} />
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary }}>{text}</Text>
    </View>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  primary,
  disabled,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        {
          backgroundColor: primary ? c.ink : c.surface,
          borderColor: primary ? c.ink : c.borderStrong,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <Feather name={icon} size={14} color={primary ? "#fff" : c.ink} />
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 13,
          color: primary ? "#fff" : c.ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Banner({ icon, text }: { icon: React.ComponentProps<typeof Feather>["name"]; text: string }) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        marginTop: 16,
        padding: 14,
        borderRadius: c.radius,
        backgroundColor: c.backgroundAlt,
        borderColor: c.border,
        borderWidth: StyleSheet.hairlineWidth,
      }}
    >
      <Feather name={icon} size={16} color={c.secondary} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
        {text}
      </Text>
    </View>
  );
}

function CalendarSourceCard() {
  const c = useColors();
  const [status, setStatus] = useState<CalendarPermissionStatus | "loading">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getCalendarPermissionStatus().then((s) => {
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, []);

  const onGrant = async () => {
    tapFeedback();
    setBusy(true);
    const ok = await requestCalendarPermission();
    const next = await getCalendarPermissionStatus();
    setStatus(next);
    setBusy(false);
    if (!ok && next === "denied") {
      Alert.alert(
        "Kalenderzugriff verweigert",
        "Erlaube FoodLoop den Kalenderzugriff in den Einstellungen, um Termine zu übernehmen.",
      );
    }
  };

  // Per-state copy + control.
  let note = "";
  let control: React.ReactNode = null;
  if (status === "loading") {
    note = "Wird geprüft …";
  } else if (status === "web") {
    note = "Verfügbar";
    control = (
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.tertiary, lineHeight: 18 }}>
        Im Web werden Termine als .ics-Datei heruntergeladen, die du in deinen Kalender importierst.
        Tippe dazu bei einer Buchung oder im Tagesablauf auf „Zum Kalender hinzufügen".
      </Text>
    );
  } else if (status === "granted") {
    note = "Verbunden";
    control = (
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.tertiary, lineHeight: 18 }}>
        FoodLoop kann Termine in deinen Kalender schreiben. Tippe bei einer Buchung oder im Tagesablauf
        auf „Zum Kalender hinzufügen".
      </Text>
    );
  } else if (status === "unsupported") {
    note = "Nicht verfügbar";
    control = (
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.tertiary, lineHeight: 18 }}>
        Auf diesem Gerät ist kein Kalender verfügbar.
      </Text>
    );
  } else {
    // undetermined | denied
    note = status === "denied" ? "Verweigert" : "Nicht verbunden";
    control = (
      <Pressable
        onPress={onGrant}
        disabled={busy}
        style={[styles.connectBtn, { backgroundColor: c.ink, opacity: busy ? 0.6 : 1, marginTop: 12 }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <>
            <Feather name="calendar" size={16} color="#fff" />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
              Kalenderzugriff erlauben
            </Text>
          </>
        )}
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.iconBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name="calendar" size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>Gerätekalender</Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.tertiary, marginTop: 2 }}>
            {note}
          </Text>
        </View>
      </View>
      {control ? <View style={{ marginTop: 12 }}>{control}</View> : null}
    </View>
  );
}

function PlaceholderRow({
  icon,
  name,
  note,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  name: string;
  note: string;
  onPress?: () => void;
}) {
  const c = useColors();
  const inner = (
    <View style={[styles.placeholderRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={[styles.iconBoxSm, { backgroundColor: c.backgroundAlt }]}>
        <Feather name={icon} size={15} color={onPress ? c.ink : c.tertiary} />
      </View>
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>{name}</Text>
      {onPress ? (
        <Feather name="chevron-right" size={16} color={c.tertiary} />
      ) : (
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>{note}</Text>
      )}
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        {inner}
      </Pressable>
    );
  }
  return inner;
}

function SectionLabel({
  icon,
  title,
  subtitle,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle?: string;
}) {
  const c = useColors();
  return (
    <View style={{ marginTop: 28, marginBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Feather name={icon} size={16} color={c.ink} />
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>{title}</Text>
      </View>
      {subtitle ? (
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 4 }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const OTHER_CATEGORIES: {
  id: string;
  name: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  note: string;
}[] = [
  { id: "nutrition", name: "Ernährungs-Apps", icon: "coffee", note: "Bald" },
  { id: "labs", name: "Laborwerte", icon: "droplet", note: "Öffnen" },
  { id: "shop", name: "Shop-Bestellungen", icon: "shopping-bag", note: "Bald" },
  { id: "screentime", name: "Bildschirmzeit", icon: "smartphone", note: "Bald" },
  { id: "partners", name: "Partner & Studios", icon: "users", note: "Entdecken" },
];

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  syncStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBoxSm: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  connectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 14,
  },
  placeholderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
