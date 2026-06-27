import { Feather, Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHealth } from "@/context/HealthContext";
import { useColors } from "@/hooks/useColors";

const DEVICES = [
  { id: "1", name: "Apple Watch Series 9", icon: "watch" as const, connected: true, battery: 84 },
  { id: "2", name: "WHOOP 4.0", icon: "cpu" as const, connected: false, battery: 0 },
  { id: "3", name: "Oura Ring Gen 3", icon: "circle" as const, connected: false, battery: 0 },
];

function SettingRow({
  icon,
  label,
  value,
  onPress,
  rightContent,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string;
  onPress?: () => void;
  rightContent?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <TouchableOpacity
      style={[styles.settingRow, { borderBottomColor: colors.border }]}
      onPress={onPress}
      disabled={!onPress && !rightContent}
      activeOpacity={0.7}
    >
      <View style={styles.settingLeft}>
        {icon}
        <Text style={[styles.settingLabel, { color: colors.foreground }]}>{label}</Text>
      </View>
      {rightContent ?? (
        <View style={styles.settingRight}>
          {value && <Text style={[styles.settingValue, { color: colors.mutedForeground }]}>{value}</Text>}
          {onPress && <Feather name="chevron-right" size={16} color={colors.mutedForeground} />}
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { profile, today } = useHealth();
  const [notifications, setNotifications] = useState(true);
  const [darkMode, setDarkMode] = useState(true);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const goals = ["Performance", "Weight Loss", "Endurance", "Recovery", "General Health"];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: bottomPad + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile header */}
      <View style={styles.profileHeader}>
        <View style={[styles.avatar, { backgroundColor: colors.primary + "25", borderColor: colors.primary + "50" }]}>
          <Text style={[styles.avatarText, { color: colors.primary }]}>
            {profile.name.charAt(0)}
          </Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={[styles.profileName, { color: colors.foreground }]}>{profile.name}</Text>
          <Text style={[styles.profileSub, { color: colors.mutedForeground }]}>
            {profile.age} years · {profile.goal}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }}
        >
          <Feather name="edit-2" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>

      {/* Stats summary */}
      <View style={[styles.statsRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {[
          { label: "Recovery", value: `${today.recovery}%`, color: colors.recovery },
          { label: "Strain", value: `${today.strain}`, color: colors.strain },
          { label: "HRV", value: `${today.hrv}ms`, color: colors.hrv },
        ].map((s, i) => (
          <React.Fragment key={s.label}>
            {i > 0 && <View style={[styles.statDivider, { backgroundColor: colors.border }]} />}
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{s.label}</Text>
            </View>
          </React.Fragment>
        ))}
      </View>

      {/* Connected Devices */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Connected Devices</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {DEVICES.map((device, i) => (
          <View
            key={device.id}
            style={[
              styles.deviceRow,
              i < DEVICES.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.deviceIcon,
                { backgroundColor: device.connected ? colors.primary + "20" : colors.muted },
              ]}
            >
              <Feather
                name={device.icon}
                size={18}
                color={device.connected ? colors.primary : colors.mutedForeground}
              />
            </View>
            <View style={styles.deviceInfo}>
              <Text style={[styles.deviceName, { color: colors.foreground }]}>{device.name}</Text>
              <Text style={[styles.deviceStatus, { color: colors.mutedForeground }]}>
                {device.connected ? `Connected · ${device.battery}% battery` : "Not connected"}
              </Text>
            </View>
            <View
              style={[
                styles.deviceBadge,
                {
                  backgroundColor: device.connected
                    ? colors.recovery + "20"
                    : colors.muted,
                },
              ]}
            >
              <Text
                style={[
                  styles.deviceBadgeText,
                  { color: device.connected ? colors.recovery : colors.mutedForeground },
                ]}
              >
                {device.connected ? "Active" : "Pair"}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Settings */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Settings</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <SettingRow
          icon={<Ionicons name="person-outline" size={18} color={colors.primary} />}
          label="Goal"
          value={profile.goal}
          onPress={() => {}}
        />
        <SettingRow
          icon={<Feather name="bell" size={18} color={colors.sleep} />}
          label="Notifications"
          rightContent={
            <Switch
              value={notifications}
              onValueChange={(v) => {
                setNotifications(v);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              trackColor={{ false: colors.muted, true: colors.primary + "60" }}
              thumbColor={notifications ? colors.primary : colors.mutedForeground}
            />
          }
        />
        <SettingRow
          icon={<Feather name="moon" size={18} color={colors.hrv} />}
          label="Dark Mode"
          rightContent={
            <Switch
              value={darkMode}
              onValueChange={(v) => {
                setDarkMode(v);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              trackColor={{ false: colors.muted, true: colors.primary + "60" }}
              thumbColor={darkMode ? colors.primary : colors.mutedForeground}
            />
          }
        />
        <SettingRow
          icon={<Feather name="shield" size={18} color={colors.strain} />}
          label="Privacy"
          onPress={() => {}}
        />
        <SettingRow
          icon={<Feather name="help-circle" size={18} color={colors.mutedForeground} />}
          label="Help & Support"
          onPress={() => {}}
        />
      </View>

      {/* Sign out */}
      <TouchableOpacity
        style={[styles.signOutBtn, { borderColor: colors.destructive + "40" }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          Alert.alert("Sign Out", "Are you sure you want to sign out?", [
            { text: "Cancel", style: "cancel" },
            { text: "Sign Out", style: "destructive" },
          ]);
        }}
      >
        <Feather name="log-out" size={16} color={colors.destructive} />
        <Text style={[styles.signOutText, { color: colors.destructive }]}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginBottom: 20,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 24, fontFamily: "Inter_700Bold" },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 22, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  profileSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 2 },
  statsRow: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 28,
  },
  statItem: { flex: 1, alignItems: "center", gap: 4 },
  statDivider: { width: 1, marginVertical: 4 },
  statValue: { fontSize: 20, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  statLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 24,
    overflow: "hidden",
  },
  deviceRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  deviceIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  deviceStatus: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  deviceBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  deviceBadgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  settingLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  settingLabel: { fontSize: 15, fontFamily: "Inter_500Medium" },
  settingRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  settingValue: { fontSize: 14, fontFamily: "Inter_400Regular" },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
  },
  signOutText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
