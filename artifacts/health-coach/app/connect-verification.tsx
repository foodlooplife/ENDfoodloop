import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useGetConnectVerificationStatus,
  useGetMe,
  useSubmitConnectVerificationApplication,
} from "@workspace/api-client-react";

import { VerificationPill } from "@/components/connect/VerificationBadge";
import { showToast } from "@/components/StatusToast";
import { ErrorState, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useConnectInvalidate } from "@/hooks/useConnectData";
import { timeAgo } from "@/lib/connectFormat";

const STATUS_LABEL: Record<string, string> = {
  draft: "Entwurf",
  submitted: "Eingereicht",
  under_review: "In Prüfung",
  approved: "Genehmigt",
  rejected: "Abgelehnt",
  needs_more_info: "Weitere Angaben nötig",
};

export default function ConnectVerificationScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const { profile } = useFoodLoop();
  const { data: me } = useGetMe();
  const statusQuery = useGetConnectVerificationStatus();
  const { invalidateVerification } = useConnectInvalidate();
  const submit = useSubmitConnectVerificationApplication();

  const status = statusQuery.data;
  const application = status?.application ?? null;
  const isVerified = status?.isVerified ?? false;

  const appStatus = application?.status;
  const isPending =
    appStatus === "submitted" ||
    appStatus === "under_review" ||
    appStatus === "needs_more_info";
  const needsMoreInfo = appStatus === "needs_more_info";

  // The form is shown when: no application, rejected, or needs_more_info (prefilled).
  const showForm = !isVerified && (!application || appStatus === "rejected" || needsMoreInfo);

  const fallbackName = me?.name ?? profile?.displayName ?? "";
  const [displayName, setDisplayName] = useState("");
  const [reason, setReason] = useState("");
  const [credentialUrl, setCredentialUrl] = useState("");
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (seeded) return;
    if (status === undefined) return;
    if (needsMoreInfo && application) {
      setDisplayName(application.displayName ?? "");
      setReason(application.reason ?? "");
      setCredentialUrl(application.credentialUrl ?? "");
    } else if (!displayName) {
      setDisplayName(fallbackName);
    }
    setSeeded(true);
  }, [seeded, status, needsMoreInfo, application, fallbackName, displayName]);

  const canSubmit =
    displayName.trim().length > 0 && reason.trim().length > 0 && !submit.isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    tapFeedback();
    submit.mutate(
      {
        data: {
          displayName: displayName.trim(),
          reason: reason.trim(),
          credentialUrl: credentialUrl.trim() || null,
        },
      },
      {
        onSuccess: () => {
          invalidateVerification();
          showToast({
            message: "Antrag eingereicht",
            detail: "Das FoodLoop-Team prüft deinen Antrag.",
            icon: "check",
          });
        },
        onError: () => {
          showToast({
            message: "Einreichen fehlgeschlagen",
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
          Verifizierung
        </Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 48 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {statusQuery.isError ? (
          <ErrorState
            title="Status nicht ladbar"
            message="Der Verifizierungsstatus konnte nicht geladen werden."
            onRetry={() => statusQuery.refetch()}
          />
        ) : isVerified ? (
          /* --- Verified success --- */
          <View style={{ gap: 16 }}>
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, alignItems: "center", gap: 12 },
              ]}
            >
              <VerificationPill />
              <Text style={[styles.cardTitle, { color: c.ink, textAlign: "center" }]}>
                Du bist ein verifizierter Creator
              </Text>
              <Text style={[styles.cardBody, { color: c.secondary, textAlign: "center" }]}>
                Deine Qualifikation wurde vom FoodLoop-Team bestätigt. Du kannst jetzt
                öffentliches Posten aktivieren, um Beiträge über deinen Freundeskreis hinaus zu teilen.
              </Text>
              <Pressable
                onPress={() => { tapFeedback(); router.push("/connect-settings" as never); }}
                style={[styles.primaryBtn, { backgroundColor: c.ink }]}
              >
                <Feather name="settings" size={16} color="#fff" />
                <Text style={styles.primaryBtnTxt}>Zu den Connect-Einstellungen</Text>
              </Pressable>
            </View>
          </View>
        ) : isPending && !needsMoreInfo ? (
          /* --- Under review / submitted --- */
          <View style={{ gap: 16 }}>
            <StatusCard application={application} />
          </View>
        ) : (
          /* --- Explainer + form (no application, rejected, or needs_more_info) --- */
          <View style={{ gap: 16 }}>
            {needsMoreInfo && application ? (
              <StatusCard application={application} />
            ) : (
              <View
                style={[
                  styles.card,
                  { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, gap: 10 },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Feather name="award" size={16} color={c.ink} />
                  <Text style={[styles.cardTitle, { color: c.ink }]}>Was bedeutet Verifizierung?</Text>
                </View>
                <Text style={[styles.cardBody, { color: c.secondary }]}>
                  Die Verifizierung ist ein Vertrauenssiegel — kein Status-Symbol. Sie zeigt,
                  dass hinter einem Profil eine echte, überprüfte Qualifikation steht (z. B.
                  Ernährungsberatung, Physiotherapie oder eine Coaching-Ausbildung).
                </Text>
                <Text style={[styles.cardBody, { color: c.secondary }]}>
                  Es geht nicht um Reichweite oder Follower. Verifizierte Creator können
                  öffentliches Posten freischalten und tragen dabei Verantwortung für
                  fundierte, sichere Gesundheitsinhalte.
                </Text>
              </View>
            )}

            {appStatus === "rejected" && application ? (
              <StatusCard application={application} />
            ) : null}

            {/* Form */}
            {showForm ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, gap: 16 },
                ]}
              >
                <Field label="Anzeigename">
                  <TextInput
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="Dein Name als Creator"
                    placeholderTextColor={c.tertiary}
                    style={[styles.input, { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.border }]}
                  />
                </Field>

                <Field label="Warum möchtest du verifiziert werden? (z.B. Ernährungsberatung, Physiotherapie, Coaching-Qualifikation)">
                  <TextInput
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Beschreibe deine Qualifikation und deinen fachlichen Hintergrund."
                    placeholderTextColor={c.tertiary}
                    multiline
                    maxLength={2000}
                    style={[
                      styles.input,
                      styles.inputMultiline,
                      { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.border },
                    ]}
                  />
                  <Text style={[styles.counter, { color: c.tertiary }]}>{reason.length}/2000</Text>
                </Field>

                <Field label="Link zu Nachweis/Qualifikation (optional)">
                  <TextInput
                    value={credentialUrl}
                    onChangeText={setCredentialUrl}
                    placeholder="https://…"
                    placeholderTextColor={c.tertiary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    style={[styles.input, { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.border }]}
                  />
                </Field>

                <Pressable
                  onPress={handleSubmit}
                  disabled={!canSubmit}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: c.ink },
                    !canSubmit && { opacity: 0.5 },
                  ]}
                >
                  <Feather name="send" size={16} color="#fff" />
                  <Text style={styles.primaryBtnTxt}>
                    {submit.isPending
                      ? "Wird eingereicht…"
                      : needsMoreInfo
                        ? "Erneut einreichen"
                        : "Antrag einreichen"}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Privacy note */}
            <View style={[styles.privacyNote, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
              <Feather name="lock" size={13} color={c.tertiary} />
              <Text style={[styles.privacyNoteTxt, { color: c.tertiary }]}>
                Dein Antrag wird vom FoodLoop-Team geprüft. Eingereichte Nachweise und Links
                werden vertraulich behandelt und nicht öffentlich angezeigt.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function StatusCard({
  application,
}: {
  application: { status: string; reviewNote?: string | null; createdAt?: string } | null;
}) {
  const c = useColors();
  if (!application) return null;
  const label = STATUS_LABEL[application.status] ?? application.status;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, gap: 10 },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Feather name="clock" size={16} color={c.ink} />
        <Text style={[styles.cardTitle, { color: c.ink }]}>Status: {label}</Text>
      </View>
      {application.status === "needs_more_info" ? (
        <Text style={[styles.cardBody, { color: c.secondary }]}>
          Das FoodLoop-Team benötigt weitere Angaben. Bitte ergänze deinen Antrag und reiche ihn erneut ein.
        </Text>
      ) : application.status === "rejected" ? (
        <Text style={[styles.cardBody, { color: c.secondary }]}>
          Dein Antrag wurde nicht bewilligt. Du kannst einen neuen Antrag stellen.
        </Text>
      ) : (
        <Text style={[styles.cardBody, { color: c.secondary }]}>
          Dein Antrag wird geprüft. Du erhältst eine Rückmeldung, sobald die Prüfung abgeschlossen ist.
        </Text>
      )}
      {application.reviewNote ? (
        <View style={[styles.noteBox, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
          <Text style={[styles.noteLabel, { color: c.tertiary }]}>ANMERKUNG DES TEAMS</Text>
          <Text style={[styles.cardBody, { color: c.ink }]}>{application.reviewNote}</Text>
        </View>
      ) : null}
      {application.createdAt ? (
        <Text style={[styles.metaTime, { color: c.tertiary }]}>
          Eingereicht {timeAgo(application.createdAt)}
        </Text>
      ) : null}
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.fieldLabel, { color: c.secondary }]}>{label}</Text>
      {children}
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
  scrollContent: { padding: 20, gap: 16 },
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16, letterSpacing: -0.2 },
  cardBody: { fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 20 },
  fieldLabel: { fontFamily: "Inter_500Medium", fontSize: 12.5, lineHeight: 17 },
  input: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inputMultiline: { minHeight: 110, textAlignVertical: "top" },
  counter: { fontFamily: "Inter_400Regular", fontSize: 11, textAlign: "right" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 2,
  },
  primaryBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14.5, color: "#fff" },
  noteBox: { padding: 12, gap: 5 },
  noteLabel: { fontFamily: "Inter_600SemiBold", fontSize: 10.5, letterSpacing: 1 },
  metaTime: { fontFamily: "Inter_400Regular", fontSize: 12 },
  privacyNote: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12 },
  privacyNoteTxt: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, flex: 1 },
});
