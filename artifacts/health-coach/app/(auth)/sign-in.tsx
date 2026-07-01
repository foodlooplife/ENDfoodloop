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
import { useSignIn } from "@clerk/expo";
import { LogoFull } from "@/components/Logo";
import { SSOButtons } from "@/components/auth/SSOButtons";
import { useColors } from "@/hooks/useColors";
import { consumePendingRoute } from "@/lib/pendingRoute";

export default function SignInScreen() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const router = useRouter();
  const c = useColors();

  const [emailAddress, setEmailAddress] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  const finalize = async () => {
    const target = (consumePendingRoute() ?? "/") as Href;
    await signIn.finalize({
      navigate: async ({ session }) => {
        if (session?.currentTask) return;
        router.replace(target);
      },
    });
  };

  const handleSubmit = async () => {
    setFormError(null);
    const { error } = await signIn.password({ emailAddress, password });
    if (error) {
      setFormError("E-Mail oder Passwort ist nicht korrekt.");
      return;
    }
    if (signIn.status === "complete") {
      await finalize();
    } else if (
      signIn.status === "needs_second_factor" ||
      signIn.status === "needs_client_trust"
    ) {
      const emailCodeFactor = signIn.supportedSecondFactors?.find(
        (f) => f.strategy === "email_code",
      );
      if (emailCodeFactor) await signIn.mfa.sendEmailCode();
    }
  };

  const handleVerify = async () => {
    setFormError(null);
    await signIn.mfa.verifyEmailCode({ code });
    if (signIn.status === "complete") {
      await finalize();
    } else {
      setFormError("Der Code ist nicht korrekt.");
    }
  };

  const busy = fetchStatus === "fetching";
  // Show the code-entry form for both second-factor and client-trust challenges.
  const needsCode =
    signIn.status === "needs_second_factor" ||
    signIn.status === "needs_client_trust";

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

          {needsCode ? (
            <>
              <Text style={[styles.title, { color: c.ink }]}>Bestätige dich</Text>
              <Text style={[styles.subtitle, { color: c.secondary }]}>
                Wir haben dir einen Code per E-Mail gesendet.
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
              {formError && <Text style={[styles.error, { color: c.ink }]}>{formError}</Text>}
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
                onPress={() => signIn.mfa.sendEmailCode()}
              >
                <Text style={[styles.linkText, { color: c.secondary }]}>
                  Neuen Code anfordern
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: c.ink }]}>Willkommen zurück</Text>
              <Text style={[styles.subtitle, { color: c.secondary }]}>
                Melde dich an, um deinen Biological Score zu sehen.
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
                placeholder="Dein Passwort"
                placeholderTextColor={c.tertiary}
                secureTextEntry
                onChangeText={setPassword}
              />
              {(formError || errors?.fields?.password || errors?.fields?.identifier) && (
                <Text style={[styles.error, { color: c.ink }]}>
                  {formError ??
                    errors?.fields?.identifier?.message ??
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
                <Text style={styles.primaryText}>Anmelden</Text>
              </Pressable>

              <View style={styles.footer}>
                <Text style={[styles.footerText, { color: c.secondary }]}>
                  Noch kein Konto?{" "}
                </Text>
                <Link href="/(auth)/sign-up" replace>
                  <Text style={[styles.footerLink, { color: c.ink }]}>Registrieren</Text>
                </Link>
              </View>
            </>
          )}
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
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 26 },
  footerText: { fontFamily: "Inter_400Regular", fontSize: 14 },
  footerLink: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  linkBtn: { alignItems: "center", marginTop: 16 },
  linkText: { fontFamily: "Inter_500Medium", fontSize: 14 },
});
