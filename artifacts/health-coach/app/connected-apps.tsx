import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  useConnectedHealth,
  type ConnectOutcome,
  type NativeConnectionState,
} from "@/hooks/useConnectedHealth";
import {
  HEALTH_DATA_TYPES,
  openNativeHealthSettings,
  type HealthMetricKey,
  type NativeHealthAvailability,
} from "@/lib/nativeHealth";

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

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const showOutcome = (name: string, o: ConnectOutcome) => {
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

  const onConnect = async (conn: NativeConnectionState) => {
    tapFeedback();
    const o = await health.connect(conn.provider);
    showOutcome(conn.name, o);
  };

  const onSync = async (conn: NativeConnectionState) => {
    tapFeedback();
    const o = await health.sync(conn.provider);
    showOutcome(conn.name, o);
  };

  const onDisconnect = (conn: NativeConnectionState) => {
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

  const onDelete = (conn: NativeConnectionState) => {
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

        {/* Native health sources */}
        <SectionLabel icon="heart" title="Health-Apps" subtitle="Apple Health & Google Health Connect" />
        {health.loading ? (
          <View style={{ paddingVertical: 24, alignItems: "center" }}>
            <ActivityIndicator color={c.ink} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {health.connections.map((conn) => (
              <ConnectionCard
                key={conn.provider}
                conn={conn}
                busy={health.busyProvider === conn.provider}
                disabled={!health.signedIn}
                onConnect={() => onConnect(conn)}
                onSync={() => onSync(conn)}
                onDisconnect={() => onDisconnect(conn)}
                onDelete={() => onDelete(conn)}
                onManage={onManage}
              />
            ))}
          </View>
        )}

        {/* Wearables (phase 2) */}
        <SectionLabel icon="watch" title="Wearables" subtitle="Direkte Geräte-Anbindung" />
        <View style={{ gap: 10 }}>
          {WEARABLES.map((w) => (
            <PlaceholderRow key={w.id} icon="activity" name={w.name} note="Bald verfügbar" />
          ))}
        </View>

        {/* Other categories */}
        <SectionLabel icon="grid" title="Weitere Quellen" subtitle="Geplante Integrationen" />
        <View style={{ gap: 10 }}>
          {OTHER_CATEGORIES.map((cat) => (
            <PlaceholderRow key={cat.id} icon={cat.icon} name={cat.name} note={cat.note} />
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
          FoodLoop importiert ausschließlich Werte, die du in deiner Health-App freigibst. Du kannst
          Berechtigungen jederzeit in den Geräteeinstellungen ändern oder importierte Daten löschen.
        </Text>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Connection card
// ---------------------------------------------------------------------------

function ConnectionCard({
  conn,
  busy,
  disabled,
  onConnect,
  onSync,
  onDisconnect,
  onDelete,
  onManage,
}: {
  conn: NativeConnectionState;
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
      {/* Title row */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.iconBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name={conn.provider === "apple_health" ? "heart" : "activity"} size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{conn.name}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: conn.connected ? c.ink : c.tertiary,
              }}
            />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
              {conn.connected ? "Verbunden" : "Nicht verbunden"}
            </Text>
          </View>
        </View>
        {busy ? <ActivityIndicator color={c.ink} /> : null}
      </View>

      {conn.connected ? (
        <>
          {/* Status + permissions */}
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

          {/* Data types */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
            {HEALTH_DATA_TYPES.map((t) => {
              const on = granted.includes(t.key);
              return (
                <View
                  key={t.key}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: on ? c.ink : c.backgroundAlt,
                      borderColor: on ? c.ink : c.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: "Inter_500Medium",
                      fontSize: 11,
                      color: on ? "#fff" : c.tertiary,
                    }}
                  >
                    {t.label}
                  </Text>
                </View>
              );
            })}
          </View>

          {/* Actions */}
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
        <Pressable
          onPress={disabled || busy ? undefined : onConnect}
          style={({ pressed }) => [
            styles.connectBtn,
            { backgroundColor: c.ink, opacity: disabled ? 0.4 : pressed ? 0.9 : 1 },
          ]}
        >
          <Feather name="link" size={15} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>Verbinden</Text>
        </Pressable>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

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

function PlaceholderRow({
  icon,
  name,
  note,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  name: string;
  note: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.placeholderRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={[styles.iconBoxSm, { backgroundColor: c.backgroundAlt }]}>
        <Feather name={icon} size={15} color={c.tertiary} />
      </View>
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>{name}</Text>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>{note}</Text>
    </View>
  );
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

const WEARABLES = [
  { id: "whoop", name: "WHOOP" },
  { id: "oura", name: "Oura Ring" },
  { id: "garmin", name: "Garmin" },
  { id: "fitbit", name: "Fitbit" },
  { id: "strava", name: "Strava" },
];

const OTHER_CATEGORIES: {
  id: string;
  name: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  note: string;
}[] = [
  { id: "nutrition", name: "Ernährungs-Apps", icon: "coffee", note: "Bald" },
  { id: "labs", name: "Laborwerte", icon: "droplet", note: "Bald" },
  { id: "shop", name: "Shop-Bestellungen", icon: "shopping-bag", note: "Bald" },
  { id: "calendar", name: "Kalender", icon: "calendar", note: "Bald" },
  { id: "screentime", name: "Bildschirmzeit", icon: "smartphone", note: "Bald" },
  { id: "partners", name: "Partner & Studios", icon: "users", note: "Bald" },
];

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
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
