import { Feather } from "@expo/vector-icons";
import { useGetBillingSubscription } from "@workspace/api-client-react";
import { useRouter } from "expo-router";
import { useClerk } from "@clerk/expo";
import * as ImagePicker from "expo-image-picker";
import React from "react";
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { tapFeedback, withAlpha } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import { CoachMark } from "@/components/CoachMark";
import { LEGAL_URLS, openLegalUrl } from "@/constants/legal";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { usePrivacyCenter } from "@/hooks/usePrivacyCenter";
import { defaultReminderTimeForRoutine } from "@/lib/pillarRoutine";
import type { PillarKey } from "@/lib/types";
import { TimePickerModal } from "@/components/TimePickerModal";
import { useWrappedList } from "@/hooks/useServerWrapped";
import { useServerRole } from "@/hooks/useServerRole";
import { useEntitlement } from "@/hooks/useEntitlement";
import { useColors } from "@/hooks/useColors";
import { ConsentGate } from "@/components/ConsentGate";
import { CONSENT_BLOCK_IDS, clinicalDataConsentGranted } from "@/lib/consentGates";
import { canAccessFeature, type EntitlementTier } from "@/lib/featureAccess";
import * as Speech from "expo-speech";
import { SPEECH_RATES, SPEECH_RATE_LABELS, useSpeechSettings } from "@/hooks/useSpeechSettings";

const ROLE_LABELS: Record<string, string> = {
  user: "Nutzer",
  coach: "Coach",
  partner: "Partner",
  admin: "Administrator",
  physio: "Physiotherapeut",
  lab_partner: "Labor-Partner",
};

function PaymentFailureBanner() {
  const c = useColors();
  const router = useRouter();
  const subQuery = useGetBillingSubscription();
  const [dismissed, setDismissed] = React.useState(false);

  const status = subQuery.data?.subscription?.status;
  const isPastDue = status === "past_due" || status === "unpaid";

  if (!isPastDue || dismissed) return null;

  return (
    <Animated.View entering={FadeInDown.duration(380)} style={{ marginBottom: 18 }}>
      <View
        style={{
          backgroundColor: c.ink,
          borderRadius: 16,
          padding: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: withAlpha("#FFFFFF", 0.12),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Feather name="alert-circle" size={18} color="#fff" />
        </View>

        <Pressable
          style={{ flex: 1 }}
          onPress={() => {
            tapFeedback();
            router.push("/membership");
          }}
        >
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 14,
              color: "#fff",
              lineHeight: 20,
            }}
          >
            Zahlung fehlgeschlagen
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12.5,
              color: withAlpha("#FFFFFF", 0.75),
              lineHeight: 18,
              marginTop: 2,
            }}
          >
            Deine Mitgliedschaft ist gefährdet. Jetzt Zahlungsmethode aktualisieren →
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            tapFeedback();
            setDismissed(true);
          }}
          hitSlop={12}
          style={{ padding: 4 }}
          accessibilityRole="button"
          accessibilityLabel="Hinweis ausblenden"
        >
          <Feather name="x" size={16} color={withAlpha("#FFFFFF", 0.5)} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

// ─── Membership tier card ────────────────────────────────────────────────────
type MemberTier = "free" | "athlete" | "longevity" | "demo" | "loading";

const MEMBERSHIP_META: Record<
  Exclude<MemberTier, "loading">,
  { icon: React.ComponentProps<typeof Feather>["name"]; label: string; tagline: string; benefits: string[] }
> = {
  free: {
    icon: "circle",
    label: "Free",
    tagline: "Einstieg in den Biological Score",
    benefits: [
      "T\u00e4glicher Biological Score (4 S\u00e4ulen)",
      "7-Tage Score-Verlauf",
      "5 Coach-Nachrichten pro Woche",
    ],
  },
  athlete: {
    icon: "zap",
    label: "Athlete",
    tagline: "F\u00fcr ambitionierte Performance",
    benefits: [
      "Voller AI-Coach \u2014 unbegrenzte Nachrichten",
      "30-Tage Score-Verlauf & HRV-Analyse",
      "Trainings-Kalibrierung & ACWR",
    ],
  },
  longevity: {
    icon: "award",
    label: "Longevity",
    tagline: "Maximale Tiefe f\u00fcr ein langes Leben",
    benefits: [
      "Alle Athlete-Features",
      "90-Tage Score-Verlauf & Longevity-Protokolle",
      "Metabolismus-Fingerprint & Foto-Analyse",
    ],
  },
  demo: {
    icon: "star",
    label: "Demo",
    tagline: "Vollst\u00e4ndiger Zugriff \u2014 Demo-Konto",
    benefits: [
      "Alle Premium-Features freigeschaltet",
      "Kein echtes Abo erforderlich",
    ],
  },
};

function MembershipCard({ tier }: { tier: MemberTier }) {
  const c = useColors();
  const nav = useRouter();

  if (tier === "loading") return null;

  const meta = MEMBERSHIP_META[tier];
  const inverted = tier === "athlete" || tier === "longevity" || tier === "demo";
  const bg = inverted ? c.ink : c.surface;
  const fg = inverted ? "#FFFFFF" : c.ink;
  const fgSub = inverted ? withAlpha("#FFFFFF", 0.55) : c.tertiary;
  const fgBen = inverted ? withAlpha("#FFFFFF", 0.8) : c.secondary;
  const checkFg = inverted ? withAlpha("#FFFFFF", 0.45) : c.tertiary;

  return (
    <Animated.View entering={FadeInDown.duration(340).delay(60)}>
      <View
        style={{
          backgroundColor: bg,
          borderRadius: c.radiusLg,
          borderWidth: inverted ? 0 : StyleSheet.hairlineWidth,
          borderColor: c.border,
          overflow: "hidden",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, paddingBottom: 10 }}>
          <View
            style={{
              width: 38, height: 38, borderRadius: 10,
              backgroundColor: inverted ? withAlpha("#FFFFFF", 0.12) : c.backgroundAlt,
              alignItems: "center", justifyContent: "center",
            }}
          >
            <Feather name={meta.icon} size={18} color={fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: fg, letterSpacing: -0.4 }}>
              {meta.label}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: fgSub, marginTop: 1 }}>
              {meta.tagline}
            </Text>
          </View>
          {!inverted ? (
            <View style={{ backgroundColor: c.ink, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" }}>Upgraden</Text>
            </View>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 7 }}>
          {meta.benefits.map((b, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <Feather name="check" size={13} color={checkFg} style={{ marginTop: 2 }} />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: fgBen, flex: 1, lineHeight: 19 }}>
                {b}
              </Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => { tapFeedback(); nav.push("/membership"); }}
          style={({ pressed }) => ({
            margin: 12, marginTop: 4,
            backgroundColor: inverted ? withAlpha("#FFFFFF", 0.1) : c.backgroundAlt,
            borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14,
            flexDirection: "row", alignItems: "center", justifyContent: "space-between",
            opacity: pressed ? 0.75 : 1,
          })}
          accessibilityRole="button"
          accessibilityLabel={!inverted ? "Mitgliedschaft upgraden" : "Mitgliedschaft verwalten"}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: fg }}>
            {!inverted ? "Jetzt upgraden \u2014 ab \u20AC9,99\u00a0/\u00a0Monat" : "Mitgliedschaft verwalten"}
          </Text>
          <Feather name="chevron-right" size={15} color={inverted ? withAlpha("#FFFFFF", 0.45) : c.tertiary} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

export default function ProfileScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signOut } = useClerk();
  const {
    account,
    profile,
    healthProfile,
    updateHealthProfile,
    reseed,
    resetOnboarding,
    resetGuidance,
    reminderTime,
    setReminderTime,
    pillarRoutines,
    routineReminders,
    setRoutineReminder,
    demoMode,
    demoExpiresAt,
  } = useFoodLoop();
  const wrappedList = useWrappedList();
  const {
    consents,
    sources,
    audit,
    toggleConsent,
    exportData,
    exportFhirData,
    deleteAccount,
  } = usePrivacyCenter();
  const { settings: speechSettings, update: updateSpeechSettings } = useSpeechSettings();
  const [germanVoices, setGermanVoices] = React.useState<Speech.Voice[]>([]);
  const [morningPickerOpen, setMorningPickerOpen] = React.useState(false);
  const [routinePickerPillar, setRoutinePickerPillar] = React.useState<PillarKey | null>(null);

  React.useEffect(() => {
    if (Platform.OS === "web") return;
    Speech.getAvailableVoicesAsync()
      .then((all) => {
        const de = all.filter((v) => v.language?.startsWith("de"));
        setGermanVoices(de);
      })
      .catch(() => {});
  }, []);

  const connectedCount = sources.filter((s) => s.connected).length;

  // Server-canonical role — drives tab routing to role-specific homes.
  // `serverRole` is null until the /api/me fetch resolves; only then do we
  // route. `effectiveRole` (fallback to localRole) is used for display/CTAs.
  const { serverRole, role: effectiveRole } = useServerRole();
  const { status: entitlementStatus } = useEntitlement();

  // One-time expired-demo upgrade prompt (per session).
  // useDemoSync is mounted app-wide in _layout.tsx; profile only handles the prompt.
  // Fires when demoExpiresAt is null (server cleared it) OR when the local
  // date is in the past — both indicate the 30-day trial has ended.
  const expiredPromptShown = React.useRef(false);
  React.useEffect(() => {
    if (!demoMode || expiredPromptShown.current) return;
    const isExpired = !demoExpiresAt ||
      Math.ceil((new Date(demoExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) <= 0;
    if (!isExpired) return;
    expiredPromptShown.current = true;
    Alert.alert(
      "Demo abgelaufen",
      "Dein 30-tägiger Demo-Zeitraum ist beendet. Upgrade jetzt, um weiterhin vollen Zugriff zu behalten.",
      [
        { text: "Später", style: "cancel" },
        { text: "Upgrade", onPress: () => router.push("/membership") },
      ],
    );
  }, [demoMode, demoExpiresAt, router]);

  // Consent-gate visibility states — shown in-place when the user navigates
  // to a sensitive section without having opted in.
  const [showClinicalGate, setShowClinicalGate] = React.useState(false);

  // Role-based automatic routing: non-user roles are routed to their
  // canonical home as soon as the server-confirmed role is known.
  //   • coach       → /community (in-app client list)
  //   • admin/partner roles → dedicated web dashboard via Linking
  // Users (role === "user") stay on the profile tab.
  // NOTE: deliberately uses `serverRole` (null until /api/me resolves),
  // not the `effectiveRole` fallback — we only route on confirmed server data.
  React.useEffect(() => {
    if (!serverRole || serverRole === "user") return; // null = still loading

    if (serverRole === "coach") {
      router.push("/community" as never);
      return;
    }

    const dashboardPath = ROLE_DASHBOARD_URLS[serverRole];
    if (dashboardPath) {
      // Admin/partner roles live in a separate web artifact; open via Linking
      // so the system browser (or webview) handles cross-artifact navigation.
      const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "")
        .replace(/\/+$/, "")
        .replace(/\/api$/, "");
      const url = base ? `${base}${dashboardPath}` : dashboardPath;
      Linking.openURL(url).catch(() => {
        // Fallback: if Linking fails (simulator / no browser), stay on profile.
      });
    }
  }, [serverRole, router]);

  const initials = profile.displayName
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const pickFromGallery = React.useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(
        "Zugriff verweigert",
        "Bitte erlaube FoodLoop den Zugriff auf deine Fotos in den Einstellungen.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: false,
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      updateHealthProfile({ ...healthProfile, imageUri: result.assets[0].uri });
    }
  }, [healthProfile, updateHealthProfile]);

  const takePhoto = React.useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(
        "Kamerazugriff verweigert",
        "Bitte erlaube FoodLoop den Kamerazugriff in den Einstellungen.",
      );
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      updateHealthProfile({ ...healthProfile, imageUri: result.assets[0].uri });
    }
  }, [healthProfile, updateHealthProfile]);

  const onAvatarPress = React.useCallback(() => {
    tapFeedback();
    if (Platform.OS === "web") {
      void pickFromGallery();
      return;
    }
    const options: { text: string; onPress?: () => void; style?: "destructive" | "cancel" }[] = [
      { text: "Foto aufnehmen", onPress: () => void takePhoto() },
      { text: "Aus Galerie wählen", onPress: () => void pickFromGallery() },
    ];
    if (healthProfile.imageUri) {
      options.push({
        text: "Foto entfernen",
        style: "destructive",
        onPress: () =>
          updateHealthProfile({ ...healthProfile, imageUri: undefined }),
      });
    }
    options.push({ text: "Abbrechen", style: "cancel" });
    Alert.alert("Profilfoto", "Wähle eine Option", options);
  }, [healthProfile, pickFromGallery, takePhoto, updateHealthProfile]);

  const onExport = React.useCallback(async () => {
    try {
      const data = await exportData();
      if (!data) {
        Alert.alert(
          "Export nicht verfügbar",
          "Melde dich an, um deine gespeicherten Daten als Datei zu exportieren.",
        );
        return;
      }
      await Share.share({
        title: "FoodLoop Datenexport",
        message: JSON.stringify(data, null, 2),
      });
    } catch {
      Alert.alert("Export fehlgeschlagen", "Bitte versuche es später erneut.");
    }
  }, [exportData]);

  const onExportFhir = React.useCallback(async () => {
    try {
      const data = await exportFhirData();
      if (!data) {
        Alert.alert(
          "Export nicht verfügbar",
          "Melde dich an, um deinen FHIR-Export für Ärzte & Partner zu erstellen.",
        );
        return;
      }
      await Share.share({
        title: "FoodLoop FHIR-Export",
        message: JSON.stringify(data, null, 2),
      });
    } catch {
      Alert.alert("Export fehlgeschlagen", "Bitte versuche es später erneut.");
    }
  }, [exportFhirData]);

  const onDeleteAccount = React.useCallback(() => {
    Alert.alert(
      "Alle Daten löschen?",
      "Dadurch werden dein Konto und sämtliche gespeicherten Daten unwiderruflich gelöscht.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Endgültig löschen",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deleteAccount();
                await signOut();
              } catch {
                Alert.alert(
                  "Löschen fehlgeschlagen",
                  "Bitte versuche es später erneut.",
                );
              }
            })();
          },
        },
      ],
    );
  }, [deleteAccount, signOut]);

  const roleLabel = account ? (ROLE_LABELS[account.role] ?? account.role) : null;

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: bottomPad + 110,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <LogoMark size={26} color={c.ink} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.4 }}>
            Profil
          </Text>
        </View>

        <CoachMark guidanceId="tour:profile" />

        <PaymentFailureBanner />

        {/* Profile header */}
        <View style={styles.profileHead}>
          <Pressable
            onPress={onAvatarPress}
            accessibilityRole="button"
            accessibilityLabel="Profilfoto ändern"
            style={({ pressed }) => [styles.avatarWrap, { opacity: pressed ? 0.8 : 1 }]}
          >
            <ProfileAvatar
              imageUri={healthProfile.imageUri}
              initials={initials}
              size={76}
            />
            <View style={[styles.avatarEditBadge, { backgroundColor: c.ink }]}>
              <Feather name="camera" size={11} color="#fff" />
            </View>
          </Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 24, color: c.ink }}>
              {profile.displayName}
            </Text>
            <Pressable
              onPress={() => {
                tapFeedback();
                router.push("/profile-edit" as never);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Profil bearbeiten"
              style={({ pressed }) => ({
                opacity: pressed ? 0.6 : 1,
                padding: 4,
              })}
            >
              <Feather name="edit-2" size={16} color={c.secondary} />
            </Pressable>
          </View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.tertiary, marginTop: 2 }}>
            {profile.city} · {profile.trainingLevel}
          </Text>
          {account ? (
            <>
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 13,
                  color: c.secondary,
                  marginTop: 6,
                }}
              >
                {account.email}
              </Text>
              {roleLabel ? (
                <View style={[styles.roleBadge, { borderColor: c.borderStrong }]}>
                  <Feather name="shield" size={12} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                    {roleLabel}
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}
          {demoMode ? (
            <Pressable
              onPress={() => {
                tapFeedback();
                router.push("/membership");
              }}
              style={({ pressed }) => ({
                marginTop: 10,
                flexDirection: "row" as const,
                alignItems: "center" as const,
                gap: 6,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.borderStrong,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
                alignSelf: "flex-start" as const,
                opacity: pressed ? 0.75 : 1,
              })}
              accessibilityRole="button"
              accessibilityLabel="Demo-Modus: Mitgliedschaft upgraden"
            >
              <Feather name="eye" size={12} color={c.ink} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                {demoExpiresAt
                  ? (() => {
                      const d = Math.ceil((new Date(demoExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                      return d > 0 ? `Demo – noch ${d} Tage` : "Demo – abgelaufen";
                    })()
                  : "Demo-Modus"
                }
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Role-specific actions — shown BEFORE goal chips for non-user roles so
            the role-appropriate primary action is the first thing visible.
            Uses effectiveRole (local fallback while server fetch is in-flight)
            so the CTA is visible immediately; routing still waits for
            server-confirmed serverRole before redirecting. */}
        <RoleActions role={effectiveRole} />

        {/* Goal chips */}
        <View style={styles.chips}>
          <Chip icon="target" label={profile.primaryGoal} color={c.ink} />
          <Chip icon="coffee" label={profile.dietaryStyle} color={c.ink} />
        </View>

        {/* Membership tier card */}
        <SectionLabel icon="award" title="Mitgliedschaft" subtitle="Aktueller Plan & Upgrade-Optionen" />
        <MembershipCard tier={entitlementStatus} />

        {/* Complete health profile */}
        <SectionLabel icon="edit-3" title="Health-Profil" subtitle="Körper, Training, Ernährung & mehr ergänzen" />
        <ControlRow
          icon="plus-circle"
          label="Profil vervollständigen"
          color={c.ink}
          onPress={() => router.push("/complete-profile")}
        />

        {/* Privacy Center */}
        <SectionLabel icon="lock" title="Privacy Center" subtitle="Du besitzt deine Daten. Granulare Kontrolle." />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          {consents.map((block, i) => (
            <View
              key={block.id}
              style={[
                styles.consentRow,
                i < consents.length - 1 && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                  {block.title}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2, lineHeight: 17 }}>
                  {block.purpose}
                </Text>
              </View>
              <Switch
                value={block.enabled}
                disabled={block.required}
                onValueChange={() => toggleConsent(block.id)}
                trackColor={{ false: c.surfaceSunken, true: c.ink }}
                thumbColor="#fff"
                ios_backgroundColor={c.surfaceSunken}
              />
            </View>
          ))}
        </View>

        {/* Legal */}
        <SectionLabel icon="file-text" title="Rechtliches" subtitle="Datenschutzerklärung & Nutzungsbedingungen" />
        <View style={{ gap: 10 }}>
          <ControlRow
            icon="shield"
            label="Datenschutzerklärung"
            color={c.ink}
            onPress={() => void openLegalUrl(LEGAL_URLS.privacy)}
          />
          <ControlRow
            icon="file-text"
            label="Nutzungsbedingungen"
            color={c.ink}
            onPress={() => void openLegalUrl(LEGAL_URLS.terms)}
          />
          <ControlRow
            icon="help-circle"
            label="Support"
            color={c.ink}
            onPress={() => void openLegalUrl(LEGAL_URLS.support)}
          />
        </View>

        {/* Data sources */}
        <SectionLabel icon="link" title="Datenquellen" subtitle="Apps & Geräte verbinden" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Pressable
            onPress={() => router.push("/connected-apps")}
            style={({ pressed }) => [styles.sourceRow, pressed && { opacity: 0.9 }]}
          >
            <View style={[styles.sourceIcon, { backgroundColor: c.backgroundAlt }]}>
              <Feather name="heart" size={16} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Apps & Geräte verwalten
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                {connectedCount > 0
                  ? `${connectedCount} ${connectedCount === 1 ? "Quelle" : "Quellen"} verbunden`
                  : "Apple Health, Health Connect & mehr"}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.tertiary} />
          </Pressable>
        </View>

        {/* Audit log */}
        <SectionLabel icon="file-text" title="Audit-Log" subtitle="Transparenz: was berechnet & synchronisiert wurde" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          {audit.map((a, i) => (
            <View
              key={a.id}
              style={[
                styles.auditRow,
                i < audit.length - 1 && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <View style={[styles.auditDot, { backgroundColor: c.ink }]} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.ink }}>
                  {a.event}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                  {a.date}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Einstellungen */}
        <SectionLabel icon="settings" title="Einstellungen" subtitle="Erinnerungen, E-Mails & Coach-Stimme" />
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>

          {/* Morning reminder time */}
          <View style={[styles.consentRow, { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Morgen-Erinnerung
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2, lineHeight: 17 }}>
                Tägliche Push-Benachrichtigung (benötigt Block I)
              </Text>
            </View>
            <Pressable
              onPress={() => {
                tapFeedback();
                if (Platform.OS === "web") {
                  const times = ["06:00", "07:00", "08:00", "09:00", "10:00", "12:00"];
                  Alert.alert(
                    "Erinnerungszeit",
                    "Wann soll FoodLoop dich täglich erinnern?",
                    [
                      ...times.map((t) => ({
                        text: `${t} Uhr${t === reminderTime ? " ✓" : ""}`,
                        onPress: () => {
                          setReminderTime(t);
                          showToast({ message: `Erinnerung auf ${t} Uhr gesetzt` });
                        },
                      })),
                      { text: "Abbrechen", style: "cancel" as const },
                    ],
                  );
                  return;
                }
                setMorningPickerOpen(true);
              }}
              hitSlop={12}
              style={({ pressed }) => ({
                opacity: pressed ? 0.7 : 1,
                flexDirection: "row" as const,
                alignItems: "center" as const,
                gap: 4,
              })}
              accessibilityRole="button"
              accessibilityLabel={`Erinnerungszeit: ${reminderTime} Uhr`}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                {reminderTime}
              </Text>
              <Feather name="chevron-down" size={14} color={c.secondary} />
            </Pressable>
          </View>

          {/* Per-pillar routine reminders — opt-in, require a saved routine */}
          {(["recover", "move", "fuel", "mind"] as const).map((pk) => {
            const routine = pillarRoutines[pk];
            if (!routine || routine.steps.length === 0) return null;
            const setting = routineReminders[pk] ?? { enabled: false, time: null };
            const pillarLabel = { recover: "Recover", move: "Move", fuel: "Fuel", mind: "Mind" }[pk];
            const autoTime = defaultReminderTimeForRoutine(routine, reminderTime);
            return (
              <React.Fragment key={pk}>
                <View style={[styles.consentRow, { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                      {pillarLabel}-Routine-Erinnerung
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2, lineHeight: 17 }}>
                      Sanfte Erinnerung an „{routine.name}" (benötigt Block I)
                    </Text>
                  </View>
                  <Switch
                    value={setting.enabled}
                    onValueChange={(v) => {
                      tapFeedback();
                      setRoutineReminder(pk, { enabled: v });
                      showToast({
                        message: v
                          ? `${pillarLabel}-Routine-Erinnerung aktiviert`
                          : `${pillarLabel}-Routine-Erinnerung deaktiviert`,
                      });
                    }}
                    trackColor={{ false: c.surfaceSunken, true: c.ink }}
                    thumbColor="#fff"
                    ios_backgroundColor={c.surfaceSunken}
                  />
                </View>

                {/* Reminder time — own time or automatic (earliest step window) */}
                {setting.enabled ? (
                  <View style={[styles.consentRow, { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        Routine-Zeit
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2, lineHeight: 17 }}>
                        {setting.time
                          ? "Eigene Uhrzeit für die Routine-Erinnerung"
                          : `Automatisch: zum frühesten Zeitfenster der Routine (${autoTime} Uhr)`}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        if (Platform.OS === "web") {
                          const times = ["06:00", "07:00", "08:00", "09:00", "10:00", "12:00", "16:00", "18:00", "20:00"];
                          Alert.alert(
                            "Routine-Erinnerungszeit",
                            `Wann soll FoodLoop dich an deine ${pillarLabel}-Routine erinnern?`,
                            [
                              {
                                text: `Automatisch (${autoTime} Uhr)${setting.time === null ? " ✓" : ""}`,
                                onPress: () => {
                                  setRoutineReminder(pk, { time: null });
                                  showToast({ message: `Routine-Erinnerung folgt dem Zeitfenster (${autoTime} Uhr)` });
                                },
                              },
                              ...times.map((t) => ({
                                text: `${t} Uhr${t === setting.time ? " ✓" : ""}`,
                                onPress: () => {
                                  setRoutineReminder(pk, { time: t });
                                  showToast({ message: `Routine-Erinnerung auf ${t} Uhr gesetzt` });
                                },
                              })),
                              { text: "Abbrechen", style: "cancel" as const },
                            ],
                          );
                          return;
                        }
                        setRoutinePickerPillar(pk);
                      }}
                      hitSlop={12}
                      style={({ pressed }) => ({
                        opacity: pressed ? 0.7 : 1,
                        flexDirection: "row" as const,
                        alignItems: "center" as const,
                        gap: 4,
                      })}
                      accessibilityRole="button"
                      accessibilityLabel={`Routine-Erinnerungszeit: ${setting.time ?? autoTime} Uhr`}
                    >
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                        {setting.time ?? autoTime}
                      </Text>
                      <Feather name="chevron-down" size={14} color={c.secondary} />
                    </Pressable>
                  </View>
                ) : null}
              </React.Fragment>
            );
          })}

          {/* Transactional email toggle — consent block "N" */}
          {(() => {
            const emailBlock = consents.find(
              (b) => b.id === "N" || b.id === "account_notifications",
            );
            if (!emailBlock) return null;
            return (
              <View style={[styles.consentRow, { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    {emailBlock.title}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2, lineHeight: 17 }}>
                    {emailBlock.purpose}
                  </Text>
                </View>
                <Switch
                  value={emailBlock.enabled}
                  onValueChange={() => toggleConsent(emailBlock.id)}
                  trackColor={{ false: c.surfaceSunken, true: c.ink }}
                  thumbColor="#fff"
                  ios_backgroundColor={c.surfaceSunken}
                />
              </View>
            );
          })()}

          <View style={{ paddingVertical: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <Feather name="volume-2" size={15} color={c.ink} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Vorlesegeschwindigkeit
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {SPEECH_RATES.map((rate) => {
                const active = speechSettings.rate === rate;
                return (
                  <Pressable
                    key={rate}
                    onPress={() => { tapFeedback(); void updateSpeechSettings({ rate }); }}
                    style={({ pressed }) => [
                      {
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 999,
                        borderWidth: StyleSheet.hairlineWidth,
                        backgroundColor: active ? c.ink : c.background,
                        borderColor: active ? c.ink : c.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Geschwindigkeit ${SPEECH_RATE_LABELS[rate]}`}
                  >
                    <Text style={{
                      fontFamily: active ? "Inter_600SemiBold" : "Inter_400Regular",
                      fontSize: 14,
                      color: active ? "#fff" : c.ink,
                    }}>
                      {SPEECH_RATE_LABELS[rate]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Voice picker — shown only when the device has multiple German TTS voices */}
            {germanVoices.length > 1 ? (
              <View style={{ marginTop: 18 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <Feather name="mic" size={15} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    Stimme
                  </Text>
                </View>
                <View style={{ gap: 8 }}>
                  {/* "Systemstandard" option — voice = null */}
                  {(() => {
                    const isDefault = speechSettings.voice == null;
                    return (
                      <Pressable
                        onPress={() => { tapFeedback(); void updateSpeechSettings({ voice: null }); }}
                        style={({ pressed }) => [
                          {
                            flexDirection: "row" as const,
                            alignItems: "center" as const,
                            gap: 10,
                            paddingHorizontal: 14,
                            paddingVertical: 10,
                            borderRadius: 12,
                            borderWidth: StyleSheet.hairlineWidth,
                            backgroundColor: isDefault ? c.ink : c.background,
                            borderColor: isDefault ? c.ink : c.border,
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isDefault }}
                        accessibilityLabel="Systemstandard-Stimme"
                      >
                        <Text style={{
                          fontFamily: isDefault ? "Inter_600SemiBold" : "Inter_400Regular",
                          fontSize: 14,
                          color: isDefault ? "#fff" : c.ink,
                          flex: 1,
                        }}>
                          Systemstandard
                        </Text>
                        {isDefault ? <Feather name="check" size={14} color="#fff" /> : null}
                      </Pressable>
                    );
                  })()}
                  {germanVoices.map((v) => {
                    const voiceName = v.name ?? v.identifier;
                    const isActive = speechSettings.voice === v.identifier;
                    return (
                      <Pressable
                        key={v.identifier}
                        onPress={() => { tapFeedback(); void updateSpeechSettings({ voice: v.identifier }); }}
                        style={({ pressed }) => [
                          {
                            flexDirection: "row" as const,
                            alignItems: "center" as const,
                            gap: 10,
                            paddingHorizontal: 14,
                            paddingVertical: 10,
                            borderRadius: 12,
                            borderWidth: StyleSheet.hairlineWidth,
                            backgroundColor: isActive ? c.ink : c.background,
                            borderColor: isActive ? c.ink : c.border,
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isActive }}
                        accessibilityLabel={`Stimme: ${voiceName}`}
                      >
                        <Text style={{
                          fontFamily: isActive ? "Inter_600SemiBold" : "Inter_400Regular",
                          fontSize: 14,
                          color: isActive ? "#fff" : c.ink,
                          flex: 1,
                        }}>
                          {voiceName}
                        </Text>
                        {v.quality ? (
                          <Text style={{
                            fontFamily: "Inter_400Regular",
                            fontSize: 11,
                            color: isActive ? "rgba(255,255,255,0.6)" : c.tertiary,
                          }}>
                            {v.quality === "Enhanced" ? "Erweitert" : v.quality === "Default" ? "Standard" : v.quality}
                          </Text>
                        ) : null}
                        {isActive ? <Feather name="check" size={14} color="#fff" /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={() => {
              tapFeedback();
              router.push("/settings/payment" as never);
            }}
            style={({ pressed }) => [
              styles.consentRow,
              { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth, opacity: pressed ? 0.75 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Zahlungsart und Rechnungsadresse verwalten"
          >
            <View
              style={[
                styles.controlIcon,
                { backgroundColor: withAlpha(c.ink, 0.08), width: 30, height: 30, borderRadius: 8 },
              ]}
            >
              <Feather name="credit-card" size={15} color={c.ink} />
            </View>
            <View style={{ flex: 1, paddingLeft: 10 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Zahlungsart & Adresse
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                Karte, Rechnungsadresse & Stripe-Portal
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.tertiary} />
          </Pressable>
        </View>

        {/* FoodLoop Wrapped */}
        <SectionLabel
          icon="gift"
          title="FoodLoop Wrapped"
          subtitle="Dein Monat & Jahr als Story — bereit zum Teilen"
        />
        <View style={{ gap: 10 }}>
          <ControlRow
            icon="zap"
            label="Wrapped öffnen"
            color={c.ink}
            onPress={() => router.push("/wrapped")}
          />
          {wrappedList.entries.length ? (
            <View style={{ gap: 8 }}>
              {wrappedList.entries.slice(0, 6).map((w) => (
                <Pressable
                  key={`${w.periodKind}:${w.periodKey}`}
                  onPress={() => {
                    tapFeedback();
                    router.push(`/wrapped?period=${w.periodKey}` as never);
                  }}
                  style={({ pressed }) => [
                    styles.controlRow,
                    {
                      backgroundColor: c.surface,
                      borderColor: c.border,
                      borderRadius: c.radius,
                    },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <View
                    style={[
                      styles.controlIcon,
                      { backgroundColor: withAlpha(c.ink, 0.08) },
                    ]}
                  >
                    <Feather
                      name={w.periodKind === "year" ? "award" : "calendar"}
                      size={16}
                      color={c.ink}
                    />
                  </View>
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: "Inter_500Medium",
                      fontSize: 15,
                      color: c.ink,
                    }}
                  >
                    {w.periodLabel}
                  </Text>
                  <Text
                    style={{
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 14,
                      color: c.secondary,
                      marginRight: 6,
                    }}
                  >
                    {w.headlineScore}
                  </Text>
                  <Feather name="chevron-right" size={18} color={c.tertiary} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {/* Gesundheit & Protokolle */}
        <SectionLabel icon="heart" title="Gesundheit & Protokolle" subtitle="Recovery, Reha, Prävention & Reisen" />
        <View style={{ gap: 10 }}>
          <ControlRow
            icon="moon"
            label="Recovery Mode"
            color={c.ink}
            onPress={() => router.push("/recovery")}
          />
          <ControlRow
            icon="activity"
            label="Reha-Modus öffnen"
            color={c.ink}
            onPress={() => router.push("/rehab")}
          />
          {/* Clinical / lab data — dual-gated at render time:
              1. featureAccess: canAccessFeature("longevity"+) — entitlement check
              2. ConsentGate: block M (clinicalData) — DSGVO consent check
              Both must pass before the CGM/lab route is shown. */}
          <ConsentGate
            granted={
              canAccessFeature(entitlementStatus as EntitlementTier, "lab_timeline_clinical") &&
              clinicalDataConsentGranted(consents)
            }
            icon="activity"
            title="Lab Timeline"
            description="Verfügbar ab Longevity-Tarif. Aktiviere die Klinische-Daten-Freigabe, um CGM-Verläufe, Laborwerte und EKG-Daten zu synchronisieren."
            enableLabel="Klinische Daten aktivieren"
            onEnable={() => toggleConsent(CONSENT_BLOCK_IDS.clinicalData)}
          >
            <ControlRow
              icon="activity"
              label="Lab Timeline öffnen"
              color={c.ink}
              onPress={() => router.push("/lab-timeline")}
            />
          </ConsentGate>
          <ControlRow
            icon="navigation"
            label="Travel Mode"
            color={c.ink}
            onPress={() => router.push("/travel" as never)}
          />
          <ControlRow
            icon="book-open"
            label="Artikel & Wissen"
            color={c.ink}
            onPress={() => router.push("/article/archive" as any)}
          />
        </View>

        {/* Features */}
        <SectionLabel icon="zap" title="Features" subtitle="Autopilot, Community, Rewards & Wallet" />
        <View style={{ gap: 10 }}>
          <ControlRow
            icon="compass"
            label="Autopilot öffnen"
            color={c.ink}
            onPress={() => router.push("/autopilot")}
          />
          <ControlRow
            icon="users"
            label="Connect öffnen"
            color={c.ink}
            onPress={() => router.push("/discover?sub=friends" as never)}
          />
          <ControlRow
            icon="gift"
            label="Rewards öffnen"
            color={c.ink}
            onPress={() => router.push("/rewards")}
          />
          <ControlRow
            icon="credit-card"
            label="Wallet öffnen"
            color={c.ink}
            onPress={() => router.push("/wallet")}
          />
        </View>

        {/* Account & Abo */}
        <SectionLabel icon="briefcase" title="Account & Abo" subtitle="Mitgliedschaft & Investor" />
        <View style={{ gap: 10 }}>
          <ControlRow
            icon="award"
            label="Mitgliedschaft & Pläne"
            color={c.ink}
            onPress={() => router.push("/membership")}
          />
          <ControlRow
            icon="trending-up"
            label="Investor-Demo öffnen"
            color={c.ink}
            onPress={() => router.push("/investor")}
          />
        </View>

        {/* Einstellungen */}
        <SectionLabel icon="settings" title="App-Einstellungen" subtitle="Benachrichtigungen, Siri & Demo" />
        <View style={{ gap: 10 }}>
          <ControlRow
            icon="bell"
            label="Benachrichtigungen"
            color={c.ink}
            onPress={() => router.push("/notifications")}
          />
          <ControlRow
            icon="mic"
            label="Siri & Sprachbefehle"
            color={c.ink}
            onPress={() => router.push("/siri-shortcuts" as any)}
          />
          <ControlRow
            icon="settings"
            label="Demo-Einstellungen"
            color={c.ink}
            onPress={() => router.push("/demo-settings")}
          />
          <ControlRow
            icon="play-circle"
            label="Onboarding erneut starten"
            color={c.ink}
            onPress={resetOnboarding}
          />
          <ControlRow
            icon="eye-off"
            label="Hinweise zurücksetzen"
            color={c.ink}
            onPress={() => {
              resetGuidance();
              showToast({ message: "Hinweise zurückgesetzt", icon: "eye-off" });
            }}
          />
        </View>

        {/* Data controls */}
        <SectionLabel icon="sliders" title="Datenkontrolle" />
        <View style={{ gap: 10 }}>
          <ControlRow icon="download" label="Daten exportieren" color={c.ink} onPress={() => void onExport()} />
          <ControlRow
            icon="file-text"
            label="FHIR-Export für Ärzte & Partner"
            color={c.ink}
            onPress={() => void onExportFhir()}
          />
          <ControlRow icon="refresh-ccw" label="Demo zurücksetzen" color={c.ink} onPress={reseed} />
          <ControlRow icon="trash-2" label="Alle Daten löschen" color={c.red} onPress={onDeleteAccount} />
        </View>

        {/* Account */}
        {account ? (
          <>
            <SectionLabel icon="user" title="Konto" />
            <View style={{ gap: 10 }}>
              <ControlRow
                icon="log-out"
                label="Abmelden"
                color={c.ink}
                onPress={() => {
                  void signOut();
                }}
              />
            </View>
          </>
        ) : null}

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 20, lineHeight: 16 }}>
          FoodLoop ist ein Wellness-Produkt und ersetzt keine medizinische Beratung.
        </Text>
      </ScrollView>

      <TimePickerModal
        visible={morningPickerOpen}
        title="Erinnerungszeit"
        initialTime={reminderTime}
        onClose={() => setMorningPickerOpen(false)}
        onConfirm={(t) => {
          setReminderTime(t);
          setMorningPickerOpen(false);
          showToast({ message: `Erinnerung auf ${t} Uhr gesetzt` });
        }}
      />

      {routinePickerPillar
        ? (() => {
            const pk = routinePickerPillar;
            const routine = pillarRoutines[pk];
            if (!routine) return null;
            const setting = routineReminders[pk] ?? { enabled: false, time: null };
            const pillarLabel = { recover: "Recover", move: "Move", fuel: "Fuel", mind: "Mind" }[pk];
            const autoTime = defaultReminderTimeForRoutine(routine, reminderTime);
            return (
              <TimePickerModal
                visible
                title={`${pillarLabel}-Routine`}
                initialTime={setting.time ?? autoTime}
                onClose={() => setRoutinePickerPillar(null)}
                onConfirm={(t) => {
                  setRoutineReminder(pk, { time: t });
                  setRoutinePickerPillar(null);
                  showToast({ message: `Routine-Erinnerung auf ${t} Uhr gesetzt` });
                }}
                automaticOption={{
                  label: `Automatisch (${autoTime} Uhr)`,
                  selected: setting.time === null,
                  onSelect: () => {
                    setRoutineReminder(pk, { time: null });
                    setRoutinePickerPillar(null);
                    showToast({ message: `Routine-Erinnerung folgt dem Zeitfenster (${autoTime} Uhr)` });
                  },
                }}
              />
            );
          })()
        : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Role-specific CTAs
// ---------------------------------------------------------------------------

const ROLE_DASHBOARD_URLS: Partial<Record<string, string>> = {
  admin:            "/admin-dashboard/",
  partner:          "/partners/",
  gym:              "/partners/",
  physio:           "/partners/",
  lab_partner:      "/partners/",
};

const ROLE_CTA_LABELS: Partial<Record<string, { icon: React.ComponentProps<typeof Feather>["name"]; label: string; sublabel: string }>> = {
  coach: {
    icon: "users",
    label: "Klienten-Liste öffnen",
    sublabel: "Deine betreuten Nutzer & deren Scores",
  },
  admin: {
    icon: "shield",
    label: "Admin-Dashboard öffnen",
    sublabel: "Nutzerverwaltung, Rollen & Systemkonfiguration",
  },
  partner: {
    icon: "external-link",
    label: "Partner-Dashboard öffnen",
    sublabel: "Dein FoodLoop-Partnerprofil & Analytics",
  },
  gym: {
    icon: "external-link",
    label: "Partner-Dashboard öffnen",
    sublabel: "Gym-Analytics & Mitglieder-Insights",
  },
  physio: {
    icon: "external-link",
    label: "Partner-Dashboard öffnen",
    sublabel: "Physiotherapie-Portal & Patientenübersicht",
  },
  lab_partner: {
    icon: "external-link",
    label: "Partner-Dashboard öffnen",
    sublabel: "Labor-Portal & Testergebnis-Import",
  },
};

function RoleActions({ role }: { role: string }) {
  const c = useColors();
  const router = useRouter();
  const cta = ROLE_CTA_LABELS[role];
  const dashboardPath = ROLE_DASHBOARD_URLS[role];

  if (!cta || role === "user") return null;

  const handlePress = async () => {
    tapFeedback();
    if (role === "coach") {
      router.push("/community" as never);
      return;
    }
    if (dashboardPath) {
      try {
        // On native, relative paths are invalid — construct an absolute URL from
        // the API base env var or from the window origin (web).  Falls back to
        // the Replit preview domain which is always absolute.
        const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "")
          .replace(/\/api\/?$/, "")
          .replace(/\/$/, "");
        const origin =
          base ||
          (typeof window !== "undefined" && window.location?.origin) ||
          "";
        const url = origin ? `${origin}${dashboardPath}` : dashboardPath;
        if (!url.startsWith("http")) {
          showToast({ message: "Dashboard-URL nicht konfiguriert — bitte API-URL setzen", icon: "alert-circle" });
          return;
        }
        const canOpen = await Linking.canOpenURL(url);
        if (canOpen) {
          await Linking.openURL(url);
        } else {
          showToast({ message: "Dashboard konnte nicht geöffnet werden", icon: "alert-circle" });
        }
      } catch {
        showToast({ message: "Dashboard konnte nicht geöffnet werden", icon: "alert-circle" });
      }
    }
  };

  return (
    <>
      <SectionLabel
        icon={cta.icon}
        title="Meine Rolle"
        subtitle="Rollenspezifische Aktionen"
      />
      <Pressable
        onPress={() => void handlePress()}
        style={({ pressed }) => [
          styles.controlRow,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderRadius: c.radius,
          },
          pressed && { opacity: 0.9 },
        ]}
        accessibilityRole="button"
        accessibilityLabel={cta.label}
      >
        <View style={[styles.controlIcon, { backgroundColor: c.backgroundAlt }]}>
          <Feather name={cta.icon} size={16} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>
            {cta.label}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
            {cta.sublabel}
          </Text>
        </View>
        <Feather name="chevron-right" size={18} color={c.tertiary} />
      </Pressable>
    </>
  );
}

// ---------------------------------------------------------------------------
// Section label
// ---------------------------------------------------------------------------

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
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>
          {title}
        </Text>
      </View>
      {subtitle ? (
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 4 }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

function Chip({
  icon,
  label,
  color,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  color: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.chip, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Feather name={icon} size={14} color={color} />
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>{label}</Text>
    </View>
  );
}

function ControlRow({
  icon,
  label,
  color,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  color: string;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.controlRow,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={[styles.controlIcon, { backgroundColor: withAlpha(color, 0.12) }]}>
        <Feather name={icon} size={16} color={color} />
      </View>
      <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>
        {label}
      </Text>
      <Feather name="chevron-right" size={18} color={c.tertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  profileHead: { alignItems: "center", marginTop: 8, marginBottom: 18 },
  avatarWrap: {
    position: "relative",
    width: 76,
    height: 76,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarEditBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#F5F5F7",
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chips: { flexDirection: "row", gap: 10, justifyContent: "center", flexWrap: "wrap" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  card: {
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
  },
  sourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
  },
  sourceIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  auditRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  auditDot: { width: 8, height: 8, borderRadius: 4 },
  controlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  controlIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
