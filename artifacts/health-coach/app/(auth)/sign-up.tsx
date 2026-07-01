import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type Href, Link, useRouter } from "expo-router";
import { useAuth, useSignUp } from "@clerk/expo";
import { LogoFull } from "@/components/Logo";
import { SSOButtons } from "@/components/auth/SSOButtons";
import { LEGAL_URLS, openLegalUrl } from "@/constants/legal";
import { useColors } from "@/hooks/useColors";
import { consumePendingRoute } from "@/lib/pendingRoute";

export default function SignUpScreen() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const c = useColors();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  const handleSubmit = async () => {
    setFormError(null);
    const { error } = await signUp.password({ emailAddress, password });
    if (error) {
      setFormError("Registrierung fehlgeschlagen. Prüfe E-Mail und Passwort.");
      return;
    }
    await signUp.verifications.sendEmailCode();
  };

  const handleVerify = async () => {
    setFormError(null);
    await signUp.verifications.verifyEmailCode({ code });
    if (signUp.status === "complete") {
      const target = (consumePendingRoute() ?? "/") as Href;
      await signUp.finalize({
        navigate: async ({ session }) => {
          if (session?.currentTask) return;
          router.replace(target);
        },
      });
    } else {
      setFormError("Der Code ist nicht korrekt.");
    }
  };

  if (signUp.status === "complete" || isSignedIn) return null;

  const busy = fetchStatus === "fetching";
  const verifying =
    signUp.status === "missing_requirements" &&
    signUp.unverifiedFields.includes("email_address") &&
    signUp.missingFields.length === 0;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brand}>
            <LogoFull color={c.ink} width={150} />
          </View>

          {verifying ? (
            <>
              <Text style={[styles.title, { color: c.ink }]}>Bestätige deine E-Mail</Text>
              <Text style={[styles.subtitle, { color: c.secondary }]}>
                Wir haben dir einen Code an {emailAddress} gesendet.
              </Text>
              <Text style={[styles.label, { color: c.secondary }]}>Code</Text>
              <TextInput
                style={[styles.input, { borderColor: c.borderStrong, color: c.ink }]}
                value={code}
                placeholder="123456"
                placeholderTextColor={c.tertiary}
                onChangeText={setCode}
                keyboardType="numeric"
              />
              {(formError || errors?.fields?.code) && (
                <Text style={[styles.error, { color: c.ink }]}>
                  {formError ?? errors?.fields?.code?.message}
                </Text>
              )}
              <Pressable
                style={({ pressed }) => [
                  styles.primary,
                  { backgroundColor: c.ink },
                  (busy || !code) && styles.disabled,
                  pressed && styles.pressed,
                ]}
                onPress={handleVerify}
                disabled={busy || !code}
              >
                <Text style={styles.primaryText}>Bestätigen</Text>
              </Pressable>
              <Pressable
                style={styles.linkBtn}
                onPress={() => signUp.verifications.sendEmailCode()}
              >
                <Text style={[styles.linkText, { color: c.secondary }]}>
                  Neuen Code anfordern
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: c.ink }]}>Konto erstellen</Text>
              <Text style={[styles.subtitle, { color: c.secondary }]}>
                Starte heute mit deinem persönlichen Biological Score.
              </Text>

              <SSOButtons onError={setFormError} />

              <View style={styles.dividerRow}>
                <View style={[styles.divider, { backgroundColor: c.border }]} />
                <Text style={[styles.dividerText, { color: c.tertiary }]}>oder</Text>
                <View style={[styles.divider, { backgroundColor: c.border }]} />
              </View>

              <Text style={[styles.label, { color: c.secondary }]}>E-Mail</Text>
              <TextInput
                style={[styles.input, { borderColor: c.borderStrong, color: c.ink }]}
                autoCapitalize="none"
                value={emailAddress}
                placeholder="du@beispiel.de"
                placeholderTextColor={c.tertiary}
                onChangeText={setEmailAddress}
                keyboardType="email-address"
              />
              <Text style={[styles.label, { color: c.secondary }]}>Passwort</Text>
              <TextInput
                style={[styles.input, { borderColor: c.borderStrong, color: c.ink }]}
                value={password}
                placeholder="Mind. 8 Zeichen"
                placeholderTextColor={c.tertiary}
                secureTextEntry
                onChangeText={setPassword}
              />
              {(formError || errors?.fields?.emailAddress || errors?.fields?.password) && (
                <Text style={[styles.error, { color: c.ink }]}>
                  {formError ??
                    errors?.fields?.emailAddress?.message ??
                    errors?.fields?.password?.message}
                </Text>
              )}
              <Pressable
                style={({ pressed }) => [
                  styles.primary,
                  { backgroundColor: c.ink },
                  (busy || !emailAddress || !password) && styles.disabled,
                  pressed && styles.pressed,
                ]}
                onPress={handleSubmit}
                disabled={busy || !emailAddress || !password}
              >
                <Text style={styles.primaryText}>Registrieren</Text>
              </Pressable>

              <Text style={[styles.legal, { color: c.tertiary }]}>
                Mit der Registrierung stimmst du unserer{" "}
                <Text
                  style={[styles.legalLink, { color: c.ink }]}
                  onPress={() => void openLegalUrl(LEGAL_URLS.privacy)}
                >
                  Datenschutzerklärung
                </Text>{" "}
                und unseren{" "}
                <Text
                  style={[styles.legalLink, { color: c.ink }]}
                  onPress={() => void openLegalUrl(LEGAL_URLS.terms)}
                >
                  Nutzungsbedingungen
                </Text>{" "}
                zu.
              </Text>

              <View style={styles.footer}>
                <Text style={[styles.footerText, { color: c.secondary }]}>
                  Schon registriert?{" "}
                </Text>
                <Link href="/(auth)/sign-in" replace>
                  <Text style={[styles.footerLink, { color: c.ink }]}>Anmelden</Text>
                </Link>
              </View>
            </>
          )}

          {/* Required for sign-up flows — Clerk bot protection is on by default. */}
          <View nativeID="clerk-captcha" />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 24, paddingTop: 32, gap: 6 },
  brand: { alignItems: "center", marginBottom: 28 },
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 15, marginBottom: 22, lineHeight: 21 },
  label: { fontFamily: "Inter_500Medium", fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
  },
  primary: {
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: "#FFFFFF", fontFamily: "Inter_600SemiBold", fontSize: 16 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  error: { fontFamily: "Inter_500Medium", fontSize: 13, marginTop: 10 },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 22 },
  divider: { flex: 1, height: StyleSheet.hairlineWidth },
  dividerText: { fontFamily: "Inter_400Regular", fontSize: 13 },
  legal: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 16,
  },
  legalLink: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 26 },
  footerText: { fontFamily: "Inter_400Regular", fontSize: 14 },
  footerLink: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  linkBtn: { alignItems: "center", marginTop: 16 },
  linkText: { fontFamily: "Inter_500Medium", fontSize: 14 },
});
