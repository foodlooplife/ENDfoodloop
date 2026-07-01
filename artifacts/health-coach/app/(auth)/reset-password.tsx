import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSignIn } from "@clerk/expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { LogoFull } from "@/components/Logo";
import { LoginLoopBg } from "@/components/LoginLoopBg";
import { consumePendingRoute } from "@/lib/pendingRoute";

type Step = "loading" | "set-password" | "done" | "error";

function mapClerkError(err: unknown): string {
  const msg = (err as any)?.errors?.[0]?.message ?? (err as any)?.message ?? "";
  if (!msg) return "Etwas ist schiefgelaufen. Bitte erneut versuchen.";
  if (/password/i.test(msg)) return "Das Passwort erfüllt nicht die Anforderungen.";
  if (/token|ticket|expired/i.test(msg)) return "Der Link ist abgelaufen. Bitte fordere einen neuen an.";
  if (/invalid/i.test(msg)) return "Ungültiger Link.";
  return "Fehler beim Zurücksetzen. Bitte erneut versuchen.";
}

export default function ResetPassword() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signIn, fetchStatus } = useSignIn();

  const params = useLocalSearchParams<{
    __clerk_ticket?: string;
    __clerk_status?: string;
    token?: string;
  }>();

  const ticket = params.__clerk_ticket ?? params.token ?? "";

  const [step, setStep] = useState<Step>(ticket ? "loading" : "error");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!ticket || fetchStatus === "fetching") return;

    async function initReset() {
      try {
        await signIn.create({ strategy: "ticket", ticket });
        setStep("set-password");
      } catch (err) {
        setErrorMsg(mapClerkError(err));
        setStep("error");
      }
    }

    void initReset();
  }, [ticket, fetchStatus, signIn]);

  const handleSave = useCallback(async () => {
    if (!password) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password });
      if (error) {
        setErrorMsg(mapClerkError(error));
        return;
      }
      setStep("done");
      const target = consumePendingRoute() ?? "/";
      await signIn.finalize({
        navigate: async ({ session }) => {
          if (session?.currentTask) return;
          router.replace(target as any);
        },
      });
    } catch (err) {
      setErrorMsg(mapClerkError(err));
    } finally {
      setSaving(false);
    }
  }, [password, signIn, router]);

  return (
    <View style={styles.root}>
      <LoginLoopBg width={width} height={height} />

      <View style={[styles.logoWrap, { paddingTop: insets.top + 48 }]}>
        <LogoFull color="#FFFFFF" width={148} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.panel, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.panelHeader}>
            <Pressable
              onPress={() => router.replace("/(auth)")}
              hitSlop={12}
              accessibilityLabel="Zurück zur Anmeldung"
              accessibilityRole="button"
            >
              <Feather name="arrow-left" size={20} color="rgba(255,255,255,0.7)" />
            </Pressable>
            <Text style={styles.panelTitle}>
              {step === "done" ? "Passwort gespeichert" : "Neues Passwort"}
            </Text>
            <View style={{ width: 20 }} />
          </View>

          {step === "loading" && (
            <View style={styles.centered}>
              <ActivityIndicator color="#FFFFFF" size="large" />
              <Text style={styles.sub}>Überprüfe deinen Link…</Text>
            </View>
          )}

          {step === "error" && (
            <View style={styles.centered}>
              <Feather name="alert-circle" size={32} color="rgba(255,255,255,0.5)" />
              <Text style={styles.sub}>
                {errorMsg ?? "Der Link ist ungültig oder abgelaufen."}
              </Text>
              <Pressable
                onPress={() => router.replace("/(auth)")}
                style={styles.backBtn}
                accessibilityRole="button"
              >
                <Text style={styles.backBtnText}>Zur Anmeldung</Text>
              </Pressable>
            </View>
          )}

          {step === "set-password" && (
            <>
              <Text style={styles.sub}>
                Wähle ein neues Passwort für dein FoodLoop-Konto.
              </Text>
              <View style={styles.inputWrap}>
                <Text style={styles.inputLabel}>Neues Passwort</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Mind. 8 Zeichen"
                    placeholderTextColor="rgba(255,255,255,0.3)"
                    secureTextEntry={!showPassword}
                    selectionColor="#FFFFFF"
                    returnKeyType="done"
                    onSubmitEditing={handleSave}
                    autoFocus
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={10}
                    style={styles.eyeBtn}
                  >
                    <Feather
                      name={showPassword ? "eye-off" : "eye"}
                      size={18}
                      color="rgba(255,255,255,0.5)"
                    />
                  </Pressable>
                </View>
              </View>

              {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

              <Pressable
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (!password || saving) && styles.primaryDisabled,
                  pressed && !!password && styles.pressed,
                ]}
                onPress={handleSave}
                disabled={saving || !password}
                accessibilityLabel="Passwort speichern"
                accessibilityRole="button"
              >
                {saving ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color="#000" size="small" />
                    <Text style={styles.primaryBtnText}>Speichere…</Text>
                  </View>
                ) : (
                  <Text style={styles.primaryBtnText}>Passwort speichern</Text>
                )}
              </Pressable>
            </>
          )}

          {step === "done" && (
            <View style={styles.centered}>
              <Feather name="check-circle" size={40} color="rgba(255,255,255,0.8)" />
              <Text style={styles.sub}>
                Dein Passwort wurde erfolgreich gespeichert. Du wirst jetzt angemeldet.
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
  flex: {
    flex: 1,
  },
  logoWrap: {
    alignItems: "center",
    zIndex: 1,
    marginBottom: 24,
  },
  panel: {
    paddingHorizontal: 24,
    paddingTop: 16,
    gap: 4,
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  panelTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: "#FFFFFF",
    letterSpacing: -0.3,
    flex: 1,
    textAlign: "center",
  },
  centered: {
    alignItems: "center",
    paddingTop: 32,
    gap: 16,
  },
  sub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "rgba(255,255,255,0.5)",
    lineHeight: 21,
    textAlign: "center",
    maxWidth: 300,
  },
  inputWrap: {
    gap: 6,
    marginTop: 12,
  },
  inputLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.5)",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    height: 52,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    color: "#FFFFFF",
  },
  eyeBtn: {
    padding: 4,
  },
  error: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.65)",
    marginTop: 8,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    marginTop: 14,
  },
  primaryDisabled: {
    opacity: 0.35,
  },
  primaryBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: "#000000",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backBtn: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 24,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.15)",
  },
  backBtnText: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    color: "#FFFFFF",
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
});
