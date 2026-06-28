import { Feather } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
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

import { Card, PrimaryButton, SectionHeader, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { pushRemindersConsentGranted } from "@/lib/consentGates";

type ResultLine = { kind: "ok" | "info" | "err"; text: string };

export default function NotificationsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { consents, toggleConsent } = useFoodLoop();
  const { isSupported, status, busy, register, unregister, sendTest, triggerReminder } =
    usePushNotifications();
  const [result, setResult] = useState<ResultLine | null>(null);
  const [working, setWorking] = useState(false);

  const reminderConsent = pushRemindersConsentGranted(consents);

  const statusLabel: Record<string, string> = {
    unsupported: "Auf diesem Gerät nicht verfügbar",
    undetermined: "Noch nicht erlaubt",
    denied: "In den iOS-Einstellungen deaktiviert",
    granted: "Aktiv",
  };

  const onToggleConsent = useCallback(
    async (next: boolean) => {
      toggleConsent("I");
      setResult(null);
      if (next) {
        const s = await register();
        if (s === "granted") {
          setResult({ kind: "ok", text: "Gerät für Push registriert." });
        } else if (s === "denied") {
          setResult({
            kind: "err",
            text: "Berechtigung verweigert — bitte in den Systemeinstellungen erlauben.",
          });
        } else if (s === "unsupported") {
          setResult({
            kind: "info",
            text: "Echte Pushes brauchen einen nativen Build (nicht im Web-/Simulator-Preview).",
          });
        }
      } else {
        await unregister();
      }
    },
    [toggleConsent, register, unregister],
  );

  const runSend = useCallback(
    async (fn: () => Promise<{ sent: number }>, label: string) => {
      setWorking(true);
      setResult(null);
      try {
        const r = await fn();
        if (r.sent > 0) {
          setResult({ kind: "ok", text: `${label} an ${r.sent} Gerät(e) gesendet.` });
        } else {
          setResult({
            kind: "info",
            text: "Kein registriertes Gerät erreichbar. Auf einem nativen Build mit erlaubten Pushes landet die Nachricht hier.",
          });
        }
      } catch {
        setResult({ kind: "err", text: "Senden fehlgeschlagen. Bist du angemeldet?" });
      } finally {
        setWorking(false);
      }
    },
    [],
  );

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const resultColor =
    result?.kind === "ok" ? c.green : result?.kind === "err" ? c.orange : c.secondary;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
          gap: 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.h1, { color: c.ink }]}>Benachrichtigungen</Text>
          <Text style={[styles.sub, { color: c.secondary }]}>
            Dein täglicher Wieder-Einstieg: Tagesplan, Check-in & Coach als Push.
          </Text>
        </View>

        {/* Consent + permission */}
        <Card>
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 12, gap: 4 }}>
              <Text style={[styles.rowTitle, { color: c.ink }]}>Push-Erinnerungen</Text>
              <Text style={[styles.rowSub, { color: c.secondary }]}>
                Einwilligung für Reminder. Ohne Opt-in werden keine Pushes registriert.
              </Text>
            </View>
            <Switch
              testID="toggle-push-consent"
              value={reminderConsent}
              onValueChange={onToggleConsent}
              trackColor={{ true: c.ink, false: c.border }}
              thumbColor="#fff"
            />
          </View>
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <View style={styles.statusRow}>
            <Feather
              name={status === "granted" ? "check-circle" : "bell"}
              size={16}
              color={status === "granted" ? c.green : c.secondary}
            />
            <Text style={[styles.rowSub, { color: c.secondary }]}>
              Status: {statusLabel[status] ?? status}
            </Text>
          </View>
        </Card>

        {/* Triggers */}
        <SectionHeader title="Testen & auslösen" />
        <Card>
          <Text style={[styles.rowSub, { color: c.secondary, marginBottom: 12 }]}>
            Löse die serverseitigen Versandpfade manuell aus. Auf einem nativen Build mit
            erlaubten Pushes erscheint die Nachricht auf dem Gerät.
          </Text>
          <View style={{ gap: 10 }}>
            <PrimaryButton
              testID="btn-test-push"
              label="Test-Push senden"
              icon="send"
              onPress={() => runSend(sendTest, "Test-Push")}
            />
            <Pressable
              testID="btn-reminder-checkin"
              onPress={() => runSend(() => triggerReminder("checkin"), "Check-in-Erinnerung")}
              onPressIn={tapFeedback}
              style={({ pressed }) => [
                styles.ghostBtn,
                { borderColor: c.border },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Feather name="clock" size={18} color={c.ink} />
              <Text style={[styles.ghostText, { color: c.ink }]}>Check-in-Erinnerung</Text>
            </Pressable>
            <Pressable
              testID="btn-reminder-plan"
              onPress={() => runSend(() => triggerReminder("daily_plan"), "Tagesplan-Erinnerung")}
              onPressIn={tapFeedback}
              style={({ pressed }) => [
                styles.ghostBtn,
                { borderColor: c.border },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Feather name="sun" size={18} color={c.ink} />
              <Text style={[styles.ghostText, { color: c.ink }]}>Tagesplan-Erinnerung</Text>
            </Pressable>
          </View>

          {(working || busy) && (
            <Text style={[styles.note, { color: c.secondary }]}>Sende …</Text>
          )}
          {result && (
            <Text testID="push-result" style={[styles.note, { color: resultColor }]}>
              {result.text}
            </Text>
          )}
        </Card>

        {!isSupported && (
          <Text style={[styles.note, { color: c.secondary, paddingHorizontal: 4 }]}>
            Hinweis: Im Web-Preview und Simulator können keine echten Push-Tokens erzeugt
            werden. Das funktioniert auf einem echten Gerät bzw. nativen Build.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { fontFamily: "Inter_700Bold", fontSize: 26 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center" },
  rowTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  rowSub: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18 },
  divider: { height: 1, marginVertical: 14 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ghostBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
  },
  ghostText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  note: { fontFamily: "Inter_500Medium", fontSize: 13, marginTop: 12, lineHeight: 18 },
});
