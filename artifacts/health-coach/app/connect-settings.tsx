import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useGetConnectVerificationStatus,
  useSetConnectPublicPosting,
} from "@workspace/api-client-react";

import { VerificationPill } from "@/components/connect/VerificationBadge";
import { showToast } from "@/components/StatusToast";
import { ErrorState, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";

export default function ConnectSettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const statusQuery = useGetConnectVerificationStatus();
  const { invalidateVerification } = useConnectInvalidate();
  const setPublicPosting = useSetConnectPublicPosting();

  const status = statusQuery.data;
  const isVerified = status?.isVerified ?? false;
  const publicPostingEnabled = status?.publicPostingEnabled ?? false;

  const handleToggle = (enabled: boolean) => {
    if (!isVerified) return;
    tapFeedback();
    setPublicPosting.mutate(
      { data: { enabled } },
      {
        onSuccess: () => {
          invalidateVerification();
          showToast({
            message: enabled ? "Öffentliches Posten aktiviert" : "Öffentliches Posten deaktiviert",
            icon: enabled ? "globe" : "lock",
          });
        },
        onError: () => {
          showToast({
            message: "Änderung fehlgeschlagen",
            detail: "Bitte versuche es erneut.",
            icon: "alert-circle",
          });
        },
      },
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Navigation bar */}
      <View
        style={[
          styles.navBar,
          { paddingTop: topPad + 8, backgroundColor: c.surface, borderBottomColor: c.border },
        ]}
      >
        <Pressable onPress={() => { tapFeedback(); router.back(); }} hitSlop={8}>
          <Feather name="chevron-left" size={22} color={c.ink} />
        </Pressable>
        <Text style={[styles.navTitle, { color: c.ink }]} numberOfLines={1}>
          Connect-Einstellungen
        </Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 48 }]}
        showsVerticalScrollIndicator={false}
      >
        {statusQuery.isError ? (
          <ErrorState
            title="Einstellungen nicht ladbar"
            message="Deine Connect-Einstellungen konnten nicht geladen werden."
            onRetry={() => statusQuery.refetch()}
          />
        ) : (
          <>
            {/* Sichtbarkeit */}
            <Text style={[styles.sectionLabel, { color: c.tertiary }]}>SICHTBARKEIT</Text>
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.rowTitle, { color: c.ink }]}>Öffentliches Posten</Text>
                  <Text style={[styles.rowSub, { color: c.secondary }]}>
                    Teile Beiträge über deinen Freundeskreis hinaus.
                  </Text>
                </View>
                <Switch
                  value={publicPostingEnabled && isVerified}
                  onValueChange={handleToggle}
                  disabled={!isVerified || setPublicPosting.isPending}
                  trackColor={{ false: c.g6, true: c.ink }}
                  thumbColor="#fff"
                  ios_backgroundColor={c.g6}
                />
              </View>
              {!isVerified ? (
                <Pressable
                  onPress={() => { tapFeedback(); router.push("/connect-verification" as never); }}
                  style={[styles.hintRow, { borderTopColor: c.border }]}
                >
                  <Feather name="lock" size={13} color={c.tertiary} />
                  <Text style={[styles.hintTxt, { color: c.tertiary }]}>
                    Nur für verifizierte Creator verfügbar
                  </Text>
                  <Feather name="chevron-right" size={15} color={c.tertiary} />
                </Pressable>
              ) : null}
            </View>

            {/* Konto */}
            <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 6 }]}>KONTO</Text>
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <NavRow
                icon="award"
                title="Verifizierung"
                onPress={() => { tapFeedback(); router.push("/connect-verification" as never); }}
                right={
                  isVerified ? (
                    <VerificationPill />
                  ) : (
                    <Text style={[styles.rowValue, { color: c.tertiary }]}>Nicht verifiziert</Text>
                  )
                }
              />
              <View style={[styles.divider, { backgroundColor: c.border }]} />
              <NavRow
                icon="bookmark"
                title="Gespeicherte Beiträge"
                onPress={() => { tapFeedback(); router.push("/discover?sub=friends" as never); }}
              />
            </View>

            {/* Datenschutz */}
            <Text style={[styles.sectionLabel, { color: c.tertiary, marginTop: 6 }]}>DATENSCHUTZ</Text>
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, gap: 12, padding: 18 },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Feather name="shield" size={16} color={c.ink} />
                <Text style={[styles.cardTitle, { color: c.ink }]}>Deine Privatsphäre in Connect</Text>
              </View>
              <PrivacyLine
                text="Beiträge sind standardmäßig nur für deine Freunde sichtbar."
              />
              <PrivacyLine
                text="Keine öffentlichen Follower- oder Like-Zahlen — kein Wettbewerb um Reichweite."
              />
              <PrivacyLine
                text="Deine Gesundheitsdaten bleiben privat, solange du sie nicht ausdrücklich teilst."
              />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function NavRow({
  icon,
  title,
  onPress,
  right,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  onPress: () => void;
  right?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={styles.navRow}>
      <View style={[styles.navIcon, { backgroundColor: c.surfaceSunken }]}>
        <Feather name={icon} size={16} color={c.ink} />
      </View>
      <Text style={[styles.rowTitle, { color: c.ink, flex: 1 }]}>{title}</Text>
      {right ?? <Feather name="chevron-right" size={18} color={c.tertiary} />}
    </Pressable>
  );
}

function PrivacyLine({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
      <Feather name="check" size={14} color={c.secondary} style={{ marginTop: 2 }} />
      <Text style={[styles.privacyTxt, { color: c.secondary }]}>{text}</Text>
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
  navTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15, flex: 1, textAlign: "center" },
  scrollContent: { padding: 20, gap: 10 },
  sectionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.1 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  rowTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  rowSub: { fontFamily: "Inter_400Regular", fontSize: 12.5, lineHeight: 17 },
  rowValue: { fontFamily: "Inter_500Medium", fontSize: 13 },
  hintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hintTxt: { fontFamily: "Inter_400Regular", fontSize: 12.5, flex: 1 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  navIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 62 },
  cardTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15.5, letterSpacing: -0.2 },
  privacyTxt: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, flex: 1 },
});
