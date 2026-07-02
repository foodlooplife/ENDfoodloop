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
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Href, useRouter } from "expo-router";
import { useSignIn, useSignUp, useSSO, useClerk } from "@clerk/expo";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { Feather } from "@expo/vector-icons";
import { LogoFull } from "@/components/Logo";
import { LoginLoopBg } from "@/components/LoginLoopBg";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { LEGAL_URLS, openLegalUrl } from "@/constants/legal";
import {
  type BiometricCapability,
  authenticateWithBiometric,
  getBiometricCapability,
  isBiometricEligible,
  setBiometricEligible,
} from "@/lib/biometric";
import { consumePendingRoute } from "@/lib/pendingRoute";

WebBrowser.maybeCompleteAuthSession();

type AuthPanel = "welcome" | "signIn" | "signUp" | "forgot" | "resetCode";
type LoadingState = null | "apple" | "google" | "email" | "demo" | "biometric";

const DEMO_EMAIL = process.env.EXPO_PUBLIC_DEMO_EMAIL ?? "";
const DEMO_PASSWORD = process.env.EXPO_PUBLIC_DEMO_PASSWORD ?? "";

const PILLAR_LABELS = ["Fuel", "Move", "Recover", "Mind"];

function mapClerkError(err: unknown): string {
  const msg = (err as any)?.errors?.[0]?.message ?? (err as any)?.message ?? "";
  if (!msg) return "Etwas ist schiefgelaufen. Bitte erneut versuchen.";
  if (/password/i.test(msg)) return "Das Passwort erfüllt nicht die Anforderungen.";
  if (/email/i.test(msg)) return "Bitte eine gültige E-Mail-Adresse eingeben.";
  if (/identifier/i.test(msg)) return "E-Mail oder Passwort ist nicht korrekt.";
  if (/invalid/i.test(msg)) return "Ungültige Anmeldedaten.";
  if (/too many/i.test(msg)) return "Zu viele Versuche. Bitte warte kurz.";
  return "Anmeldung fehlgeschlagen. Bitte erneut versuchen.";
}

function loadingLabel(state: LoadingState): string {
  if (state === "demo") return "Demo wird geladen…";
  if (state === "apple" || state === "google") return "Anmeldung läuft…";
  return "Wird geladen…";
}

export default function LoginWelcome() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const reduced = useReducedMotion();
  const { setDemoMode } = useFoodLoop();

  const [panel, setPanel] = useState<AuthPanel>("welcome");
  const [loading, setLoading] = useState<LoadingState>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verifyMode, setVerifyMode] = useState(false);
  const [code, setCode] = useState("");

  // Forgot / reset-password state
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const [biometric, setBiometric] = useState<BiometricCapability>({
    supported: false,
    enrolled: false,
    type: "none",
    label: "",
  });
  const [biometricEligible, setBiometricEligibleState] = useState(false);

  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { startSSOFlow } = useSSO();
  const clerk = useClerk();

  const passwordRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);
  const newPasswordRef = useRef<TextInput>(null);

  // ── Biometric capability check ─────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [cap, eligible] = await Promise.all([getBiometricCapability(), isBiometricEligible()]);
      if (!cancelled) {
        setBiometric(cap);
        setBiometricEligibleState(eligible);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Staggered entry animations ─────────────────────────────────────────────
  const logoOpacity = useSharedValue(reduced ? 1 : 0);
  const logoScale = useSharedValue(reduced ? 1 : 0.92);
  const heroOpacity = useSharedValue(reduced ? 1 : 0);
  const buttonsOpacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) return;
    logoOpacity.value = withDelay(200, withTiming(1, { duration: 800 }));
    logoScale.value = withDelay(200, withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) }));
    heroOpacity.value = withDelay(700, withTiming(1, { duration: 600 }));
    buttonsOpacity.value = withDelay(1100, withTiming(1, { duration: 500 }));
  }, []);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));
  const heroStyle = useAnimatedStyle(() => ({ opacity: heroOpacity.value }));
  const buttonsStyle = useAnimatedStyle(() => ({ opacity: buttonsOpacity.value }));

  // ── Panel slide-up ─────────────────────────────────────────────────────────
  const panelY = useSharedValue(400);
  const panelOpacity = useSharedValue(0);

  const showPanel = useCallback(
    (next: AuthPanel) => {
      setFormError(null);
      setPanel(next);
      if (next === "welcome") {
        panelY.value = withTiming(400, { duration: 320, easing: Easing.in(Easing.cubic) });
        panelOpacity.value = withTiming(0, { duration: 280 });
      } else {
        panelY.value = 400;
        panelOpacity.value = 0;
        panelY.value = withTiming(0, { duration: 460, easing: Easing.out(Easing.cubic) });
        panelOpacity.value = withTiming(1, { duration: 360 });
      }
    },
    [panelY, panelOpacity],
  );

  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: panelY.value }],
    opacity: panelOpacity.value,
  }));

  // ── Success transition ─────────────────────────────────────────────────────
  const bgOpacity = useSharedValue(1);
  const welcomeTextOpacity = useSharedValue(0);
  const [showWelcomeText, setShowWelcomeText] = useState(false);

  const handleSuccess = useCallback(
    (isDemoMode = false) => {
      if (isDemoMode) setDemoMode(true);
      void setBiometricEligible();
      // Navigate to a pending deep-link if the user arrived via one while
      // unauthenticated, otherwise fall back to the home screen.
      const target = (consumePendingRoute() ?? "/") as Href;
      if (reduced) {
        router.replace(target);
        return;
      }
      setShowWelcomeText(true);
      logoScale.value = withTiming(1.08, { duration: 200 });
      logoOpacity.value = withSequence(
        withTiming(0.3, { duration: 250 }),
        withTiming(0, { duration: 180 }),
      );
      welcomeTextOpacity.value = withDelay(
        120,
        withSequence(
          withTiming(1, { duration: 220 }),
          withDelay(160, withTiming(0, { duration: 160 })),
        ),
      );
      bgOpacity.value = withDelay(300, withTiming(0, { duration: 320, easing: Easing.out(Easing.quad) }));
      setTimeout(() => router.replace(target), 660);
    },
    [reduced, router, setDemoMode, logoScale, logoOpacity, bgOpacity, welcomeTextOpacity],
  );

  const bgStyle = useAnimatedStyle(() => ({ opacity: bgOpacity.value }));
  const welcomeTextStyle = useAnimatedStyle(() => ({ opacity: welcomeTextOpacity.value }));

  // ── Biometric re-login ─────────────────────────────────────────────────────
  const handleBiometric = useCallback(async () => {
    setFormError(null);
    setLoading("biometric");
    try {
      const success = await authenticateWithBiometric(biometric.type);
      if (!success) {
        setLoading(null);
        return;
      }
      const sessions = clerk.client?.sessions ?? [];
      const existingSession = sessions[0];
      if (existingSession) {
        await clerk.setActive({ session: existingSession.id });
        handleSuccess();
        return;
      }
      setFormError("Sitzung abgelaufen – bitte neu anmelden.");
      showPanel("signIn");
    } catch {
      setFormError("Biometrie nicht verfügbar. Bitte per E-Mail anmelden.");
    } finally {
      setLoading(null);
    }
  }, [biometric.type, clerk, handleSuccess, showPanel]);

  // ── SSO (Apple / Google) ───────────────────────────────────────────────────
  const startSSO = useCallback(
    async (strategy: "oauth_apple" | "oauth_google") => {
      setFormError(null);
      setLoading(strategy === "oauth_apple" ? "apple" : "google");
      try {
        const { createdSessionId, setActive } = await startSSOFlow({
          strategy,
          redirectUrl: AuthSession.makeRedirectUri(),
        });
        if (createdSessionId && setActive) {
          await setActive({
            session: createdSessionId,
            navigate: async ({ session }) => {
              if (session?.currentTask) return;
              handleSuccess();
            },
          });
        }
      } catch (err) {
        setFormError(mapClerkError(err));
      } finally {
        setLoading(null);
      }
    },
    [startSSOFlow, router, handleSuccess],
  );

  // ── Email sign-in ──────────────────────────────────────────────────────────
  const handleSignIn = useCallback(async () => {
    if (!email || !password) return;
    setFormError(null);
    setLoading("email");
    try {
      const { error } = await signIn.password({ emailAddress: email, password });
      if (error) {
        setFormError(mapClerkError(error));
        return;
      }
      await signIn.finalize({
        navigate: async ({ session }) => {
          if (session?.currentTask) return;
          handleSuccess();
        },
      });
    } catch (err) {
      setFormError(mapClerkError(err));
    } finally {
      setLoading(null);
    }
  }, [email, password, signIn, router, handleSuccess]);

  // ── Email sign-up ──────────────────────────────────────────────────────────
  const handleSignUp = useCallback(async () => {
    if (!email || !password) return;
    setFormError(null);
    setLoading("email");
    try {
      const { error } = await signUp.password({ emailAddress: email, password });
      if (error) {
        setFormError(mapClerkError(error));
        return;
      }
      await signUp.verifications.sendEmailCode();
      setVerifyMode(true);
    } catch (err) {
      setFormError(mapClerkError(err));
    } finally {
      setLoading(null);
    }
  }, [email, password, signUp]);

  const handleVerifySignUp = useCallback(async () => {
    if (!code) return;
    setFormError(null);
    setLoading("email");
    try {
      await signUp.verifications.verifyEmailCode({ code });
      if (signUp.status === "complete") {
        await signUp.finalize({
          navigate: async ({ session }) => {
            if (session?.currentTask) return;
            handleSuccess();
          },
        });
      } else {
        setFormError("Ungültiger Code. Bitte erneut versuchen.");
      }
    } catch (err) {
      setFormError(mapClerkError(err));
    } finally {
      setLoading(null);
    }
  }, [code, signUp, router, handleSuccess]);

  // ── Demo sign-in ───────────────────────────────────────────────────────────
  const handleDemo = useCallback(async () => {
    if (!DEMO_EMAIL || !DEMO_PASSWORD) {
      setDemoMode(true);
      handleSuccess(true);
      return;
    }
    setFormError(null);
    setLoading("demo");
    try {
      const { error } = await signIn.password({
        emailAddress: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      });
      if (error) {
        setDemoMode(true);
        handleSuccess(true);
        return;
      }
      await signIn.finalize({
        navigate: async ({ session }) => {
          if (session?.currentTask) return;
          handleSuccess(true);
        },
      });
    } catch {
      setDemoMode(true);
      handleSuccess(true);
    } finally {
      setLoading(null);
    }
  }, [signIn, router, setDemoMode, handleSuccess]);

  // ── Forgot password ────────────────────────────────────────────────────────
  const handleForgot = useCallback(async () => {
    if (!resetEmail) return;
    setFormError(null);
    setLoading("email");
    try {
      await signIn.create({ identifier: resetEmail });
      const { error } = await signIn.resetPasswordEmailCode.sendCode();
      if (error) {
        setFormError(mapClerkError(error));
        return;
      }
      setForgotSent(true);
      showPanel("resetCode");
    } catch (err) {
      setFormError(mapClerkError(err));
    } finally {
      setLoading(null);
    }
  }, [resetEmail, signIn, showPanel]);

  const handleResetCode = useCallback(async () => {
    if (!resetCode || !newPassword) return;
    setFormError(null);
    setLoading("email");
    try {
      const { error: verifyError } = await signIn.resetPasswordEmailCode.verifyCode({
        code: resetCode,
      });
      if (verifyError) {
        setFormError(mapClerkError(verifyError));
        return;
      }
      const { error: pwError } = await signIn.resetPasswordEmailCode.submitPassword({
        password: newPassword,
      });
      if (pwError) {
        setFormError(mapClerkError(pwError));
        return;
      }
      await signIn.finalize({
        navigate: async ({ session }) => {
          if (session?.currentTask) return;
          handleSuccess();
        },
      });
    } catch (err) {
      setFormError(mapClerkError(err));
    } finally {
      setLoading(null);
    }
  }, [resetCode, newPassword, signIn, handleSuccess, router]);

  const busy = loading !== null;
  const isLoadingApple = (loading as string) === "apple";
  const isLoadingGoogle = (loading as string) === "google";
  const isLoadingEmail = (loading as string) === "email";
  const isLoadingDemo = (loading as string) === "demo";
  const isLoadingBiometric = (loading as string) === "biometric";
  const isWelcome = panel === "welcome";
  const isSignIn = panel === "signIn";
  const isSignUp = panel === "signUp";
  const isForgot = panel === "forgot";
  const isResetCode = panel === "resetCode";

  const showBiometric =
    biometric.supported && biometric.enrolled && biometricEligible;

  // Stagger indices for the welcome-panel buttons (120 ms increment each).
  let staggerIdx = 0;
  const biometricStagger = staggerIdx;
  if (showBiometric) staggerIdx += 1;
  const appleStagger = staggerIdx;
  if (Platform.OS !== "android") staggerIdx += 1;
  const googleStagger = staggerIdx;
  staggerIdx += 1;
  const emailStagger = staggerIdx;

  return (
    <Animated.View style={[styles.root, bgStyle]}>
      <LoginLoopBg width={width} height={height} />

      {showWelcomeText && (
        <Animated.View style={[styles.welcomeOverlay, welcomeTextStyle]} pointerEvents="none">
          <Text style={styles.welcomeOverlayText}>Willkommen</Text>
        </Animated.View>
      )}

      {/* Logo */}
      <Animated.View
        style={[styles.logoWrap, { paddingTop: insets.top + 48 }, logoStyle]}
        accessibilityRole="image"
        accessibilityLabel="FoodLoop Logo"
      >
        <LogoFull color="#FFFFFF" width={148} />
      </Animated.View>

      {/* Hero */}
      {isWelcome && (
        <Animated.View style={[styles.hero, heroStyle]}>
          <Text
            style={styles.headline}
            accessibilityRole="text"
            accessibilityLabel="Your body. One intelligent loop."
          >
            Your body.{"\n"}One intelligent loop.
          </Text>
          <Text style={styles.subheadline}>
            Dein persönlicher Biological Score — aus deinen Daten, für dein Leben.
          </Text>
          <View style={styles.pillRow} accessibilityRole="text">
            {PILLAR_LABELS.map((l, i) => (
              <React.Fragment key={l}>
                {i > 0 && <Text style={styles.pillDot}>·</Text>}
                <Text style={styles.pillLabel}>{l}</Text>
              </React.Fragment>
            ))}
          </View>
        </Animated.View>
      )}

      {/* Auth buttons — welcome state */}
      {isWelcome && (
        <Animated.View style={[styles.authButtons, { paddingBottom: insets.bottom + 24 }, buttonsStyle]}>
          {showBiometric && (
            <StaggerFade index={biometricStagger} reduced={reduced}>
              <BiometricButton
                type={biometric.type}
                label={biometric.label}
                loading={isLoadingBiometric}
                onPress={handleBiometric}
                disabled={busy && !isLoadingBiometric}
              />
            </StaggerFade>
          )}

          {busy && !isLoadingEmail && !isLoadingBiometric ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#FFFFFF" size="small" />
              <Text style={styles.loadingLabel}>{loadingLabel(loading)}</Text>
            </View>
          ) : (
            !isLoadingBiometric && (
              <>
                {showBiometric && (
                  <View style={styles.dividerRowWelcome}>
                    <View style={styles.divider} />
                    <Text style={styles.dividerText}>oder</Text>
                    <View style={styles.divider} />
                  </View>
                )}
                {Platform.OS !== "android" && (
                  <StaggerFade index={appleStagger} reduced={reduced}>
                    <AuthButton
                      icon="command"
                      label="Mit Apple fortfahren"
                      solid
                      onPress={() => startSSO("oauth_apple")}
                      loading={isLoadingApple}
                      accessibilityLabel="Mit Apple fortfahren"
                    />
                  </StaggerFade>
                )}
                <StaggerFade index={googleStagger} reduced={reduced}>
                  <AuthButton
                    icon="chrome"
                    label="Mit Google fortfahren"
                    onPress={() => startSSO("oauth_google")}
                    loading={isLoadingGoogle}
                    accessibilityLabel="Mit Google fortfahren"
                  />
                </StaggerFade>
                <StaggerFade index={emailStagger} reduced={reduced}>
                  <AuthButton
                    icon="mail"
                    label="Mit E-Mail fortfahren"
                    onPress={() => showPanel("signIn")}
                    accessibilityLabel="Mit E-Mail anmelden oder registrieren"
                  />
                </StaggerFade>
              </>
            )
          )}

          {formError ? (
            <Text style={styles.welcomeError}>{formError}</Text>
          ) : null}

          <Pressable
            onPress={handleDemo}
            hitSlop={8}
            disabled={busy}
            accessibilityLabel="Demo-Konto öffnen"
            accessibilityRole="button"
          >
            <Text style={styles.demoLink}>
              {isLoadingDemo ? "Lade Demo-Erlebnis…" : "Demo-Konto ansehen"}
            </Text>
          </Pressable>

          {/* Trust line */}
          <View style={styles.trustRow} accessibilityRole="text">
            <TrustIcon name="lock" />
            <TrustIcon name="shield" />
            <TrustIcon name="eye-off" />
            <Text style={styles.trustText}>Private by default. Deine Gesundheitsdaten bleiben deins.</Text>
          </View>

          <Text style={styles.terms}>
            Mit der Anmeldung stimmst du der{" "}
            <Text
              style={styles.termsLink}
              onPress={() => void openLegalUrl(LEGAL_URLS.privacy)}
              accessibilityRole="link"
            >
              Datenschutzerklärung
            </Text>
            {" "}und den{" "}
            <Text
              style={styles.termsLink}
              onPress={() => void openLegalUrl(LEGAL_URLS.terms)}
              accessibilityRole="link"
            >
              Nutzungsbedingungen
            </Text>
            {" "}zu.
          </Text>
        </Animated.View>
      )}

      {/* Forgot-password panel */}
      {(isForgot || isResetCode) && (
        <Animated.View style={[styles.panelOuter, panelStyle]}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            keyboardVerticalOffset={0}
          >
            <ScrollView
              contentContainerStyle={[styles.panel, { paddingBottom: insets.bottom + 32 }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.panelHeader}>
                <Pressable
                  onPress={() => { setForgotSent(false); setResetCode(""); setNewPassword(""); showPanel("signIn"); }}
                  hitSlop={12}
                  accessibilityLabel="Zurück zur Anmeldung"
                  accessibilityRole="button"
                >
                  <Feather name="arrow-left" size={20} color="rgba(255,255,255,0.7)" />
                </Pressable>
                <Text style={styles.panelTitle}>
                  {isResetCode ? "Neues Passwort" : "Passwort zurücksetzen"}
                </Text>
                <View style={{ width: 20 }} />
              </View>

              {isForgot && (
                <>
                  <Text style={styles.panelSub}>
                    Gib deine E-Mail-Adresse ein. Wir senden dir einen Code zum Zurücksetzen deines Passworts.
                  </Text>
                  <InputField
                    label="E-Mail-Adresse"
                    value={resetEmail}
                    onChangeText={setResetEmail}
                    placeholder="du@beispiel.de"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="done"
                    onSubmitEditing={handleForgot}
                    autoFocus
                  />
                  {formError ? <Text style={styles.error}>{formError}</Text> : null}
                  <PrimaryBtn
                    label="Code senden"
                    onPress={handleForgot}
                    loading={isLoadingEmail}
                    disabled={!resetEmail}
                    loadingLabel="Sende Code…"
                  />
                </>
              )}

              {isResetCode && (
                <>
                  <Text style={styles.panelSub}>
                    Wir haben dir einen Code an {resetEmail} gesendet. Gib ihn unten ein und wähle ein neues Passwort.
                  </Text>
                  <InputField
                    label="Bestätigungscode"
                    value={resetCode}
                    onChangeText={setResetCode}
                    placeholder="123456"
                    keyboardType="numeric"
                    returnKeyType="next"
                    onSubmitEditing={() => newPasswordRef.current?.focus()}
                    autoFocus
                  />
                  <InputField
                    ref={newPasswordRef}
                    label="Neues Passwort"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="Mind. 8 Zeichen"
                    secureTextEntry={!showNewPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleResetCode}
                    rightIcon={showNewPassword ? "eye-off" : "eye"}
                    onRightIcon={() => setShowNewPassword((v) => !v)}
                  />
                  {formError ? <Text style={styles.error}>{formError}</Text> : null}
                  <PrimaryBtn
                    label="Passwort speichern"
                    onPress={handleResetCode}
                    loading={isLoadingEmail}
                    disabled={!resetCode || !newPassword}
                    loadingLabel="Speichere Passwort…"
                  />
                  <Pressable
                    onPress={() => { setForgotSent(false); showPanel("forgot"); }}
                    style={styles.resendBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.resendText}>Neuen Code anfordern</Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </Animated.View>
      )}

      {/* Sign-in / Sign-up sliding panel */}
      {(isSignIn || isSignUp) && (
        <Animated.View style={[styles.panelOuter, panelStyle]}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            keyboardVerticalOffset={0}
          >
            <ScrollView
              contentContainerStyle={[
                styles.panel,
                { paddingBottom: insets.bottom + 32 },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Panel header */}
              <View style={styles.panelHeader}>
                <Pressable
                  onPress={() => { setVerifyMode(false); showPanel("welcome"); }}
                  hitSlop={12}
                  accessibilityLabel="Zurück zur Startseite"
                  accessibilityRole="button"
                >
                  <Feather name="arrow-left" size={20} color="rgba(255,255,255,0.7)" />
                </Pressable>
                <Text style={styles.panelTitle}>
                  {isSignIn ? "Willkommen zurück" : "FoodLoop-Konto erstellen"}
                </Text>
                <Pressable
                  onPress={() => { setVerifyMode(false); showPanel(isSignIn ? "signUp" : "signIn"); }}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={isSignIn ? "Konto erstellen" : "Anmelden"}
                >
                  <Text style={styles.switchLink}>
                    {isSignIn ? "Neu hier?" : "Anmelden"}
                  </Text>
                </Pressable>
              </View>

              {verifyMode && isSignUp ? (
                <>
                  <Text style={styles.panelSub}>
                    Wir haben dir einen Code an {email} gesendet.
                  </Text>
                  <InputField
                    label="Bestätigungscode"
                    value={code}
                    onChangeText={setCode}
                    placeholder="123456"
                    keyboardType="numeric"
                    returnKeyType="done"
                    onSubmitEditing={handleVerifySignUp}
                  />
                  {formError ? <Text style={styles.error}>{formError}</Text> : null}
                  <PrimaryBtn
                    label="Bestätigen"
                    onPress={handleVerifySignUp}
                    loading={isLoadingEmail}
                    disabled={!code}
                  />
                  <Pressable
                    onPress={() => signUp.verifications.sendEmailCode()}
                    style={styles.resendBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.resendText}>Neuen Code anfordern</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  {isSignUp && (
                    <InputField
                      label="Vorname"
                      value={name}
                      onChangeText={setName}
                      placeholder="Anna"
                      returnKeyType="next"
                      onSubmitEditing={() => (passwordRef.current as any)?.focus?.()}
                      autoFocus
                    />
                  )}
                  <InputField
                    label="E-Mail"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="du@beispiel.de"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    autoFocus={isSignIn}
                  />
                  <InputField
                    ref={passwordRef}
                    label="Passwort"
                    value={password}
                    onChangeText={setPassword}
                    placeholder={isSignUp ? "Mind. 8 Zeichen" : "Dein Passwort"}
                    secureTextEntry={!showPassword}
                    returnKeyType="done"
                    onSubmitEditing={isSignIn ? handleSignIn : handleSignUp}
                    rightIcon={showPassword ? "eye-off" : "eye"}
                    onRightIcon={() => setShowPassword((v) => !v)}
                  />

                  {formError ? <Text style={styles.error}>{formError}</Text> : null}

                  <PrimaryBtn
                    label={isSignIn ? "Anmelden" : "FoodLoop-Konto erstellen"}
                    onPress={isSignIn ? handleSignIn : handleSignUp}
                    loading={isLoadingEmail}
                    disabled={!email || !password}
                    loadingLabel={isSignIn ? "Melde dich an…" : "Erstelle deinen Loop…"}
                  />

                  {isSignIn && (
                    <Pressable
                      onPress={() => { setResetEmail(email); setFormError(null); showPanel("forgot"); }}
                      style={styles.forgotBtn}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Passwort vergessen"
                    >
                      <Text style={styles.forgotText}>Passwort vergessen?</Text>
                    </Pressable>
                  )}

                  <View style={styles.dividerRow}>
                    <View style={styles.divider} />
                    <Text style={styles.dividerText}>oder</Text>
                    <View style={styles.divider} />
                  </View>

                  {Platform.OS !== "android" && (
                    <AuthButton
                      icon="command"
                      label="Mit Apple fortfahren"
                      solid
                      onPress={() => startSSO("oauth_apple")}
                      loading={isLoadingApple}
                      dark
                      accessibilityLabel="Mit Apple fortfahren"
                    />
                  )}
                  <AuthButton
                    icon="chrome"
                    label="Mit Google fortfahren"
                    onPress={() => startSSO("oauth_google")}
                    loading={isLoadingGoogle}
                    dark
                    accessibilityLabel="Mit Google fortfahren"
                  />

                  {isSignUp && (
                    <Text style={styles.legalSmall}>
                      Mit der Registrierung stimmst du der{" "}
                      <Text
                        style={styles.legalLink}
                        onPress={() => void openLegalUrl(LEGAL_URLS.privacy)}
                        accessibilityRole="link"
                      >
                        Datenschutzerklärung
                      </Text>
                      {" "}und den{" "}
                      <Text
                        style={styles.legalLink}
                        onPress={() => void openLegalUrl(LEGAL_URLS.terms)}
                        accessibilityRole="link"
                      >
                        Nutzungsbedingungen
                      </Text>
                      {" "}zu.
                    </Text>
                  )}
                </>
              )}

              {isSignUp && <View nativeID="clerk-captcha" />}
            </ScrollView>
          </KeyboardAvoidingView>
        </Animated.View>
      )}
    </Animated.View>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function TrustIcon({ name }: { name: React.ComponentProps<typeof Feather>["name"] }) {
  return <Feather name={name} size={11} color="rgba(255,255,255,0.35)" />;
}

/** Fades a single button in with a 120 ms delay increment per index. */
function StaggerFade({
  index,
  reduced,
  baseDelay = 1150,
  children,
}: {
  index: number;
  reduced: boolean;
  baseDelay?: number;
  children: React.ReactNode;
}) {
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) return;
    opacity.value = withDelay(baseDelay + index * 120, withTiming(1, { duration: 260 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

interface BiometricButtonProps {
  type: BiometricCapability["type"];
  label: string;
  loading?: boolean;
  onPress: () => void;
  disabled?: boolean;
}

function BiometricButton({ type, label, loading, onPress, disabled }: BiometricButtonProps) {
  const iconName: React.ComponentProps<typeof Feather>["name"] =
    type === "face" ? "aperture" : "hexagon";
  return (
    <Pressable
      style={({ pressed }) => [
        styles.biometricBtn,
        (disabled || loading) && styles.primaryDisabled,
        pressed && !disabled && styles.pressed,
      ]}
      onPress={onPress}
      disabled={loading || disabled}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityHint="Authentifiziert dich mit Face ID oder Touch ID"
    >
      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#000000" size="small" />
          <Text style={styles.biometricBtnText}>Prüfe Biometrie…</Text>
        </View>
      ) : (
        <>
          <Feather name={iconName} size={20} color="#000000" />
          <Text style={styles.biometricBtnText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

interface AuthButtonProps {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  solid?: boolean;
  onPress: () => void;
  loading?: boolean;
  dark?: boolean;
  accessibilityLabel?: string;
}

function AuthButton({ icon, label, solid, onPress, loading, dark, accessibilityLabel }: AuthButtonProps) {
  const btnBg = solid
    ? dark
      ? "rgba(255,255,255,0.12)"
      : "rgba(255,255,255,0.95)"
    : dark
    ? "rgba(255,255,255,0.07)"
    : "rgba(255,255,255,0.1)";
  const txtColor = solid
    ? dark
      ? "#FFFFFF"
      : "#000000"
    : "#FFFFFF";
  const borderColor = solid ? "transparent" : "rgba(255,255,255,0.18)";

  return (
    <Pressable
      style={({ pressed }) => [
        styles.authBtn,
        { backgroundColor: btnBg, borderColor },
        pressed && styles.pressed,
      ]}
      onPress={onPress}
      disabled={loading}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={txtColor} size="small" />
      ) : (
        <>
          <Feather name={icon} size={18} color={txtColor} />
          <Text style={[styles.authBtnText, { color: txtColor }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

interface InputFieldProps {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: React.ComponentProps<typeof TextInput>["keyboardType"];
  autoCapitalize?: React.ComponentProps<typeof TextInput>["autoCapitalize"];
  returnKeyType?: React.ComponentProps<typeof TextInput>["returnKeyType"];
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
  rightIcon?: React.ComponentProps<typeof Feather>["name"];
  onRightIcon?: () => void;
}

const InputField = React.forwardRef<TextInput, InputFieldProps>(function InputField(
  { label, rightIcon, onRightIcon, ...props },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.inputWrap}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          focused && styles.inputFocused,
        ]}
      >
        <TextInput
          ref={ref}
          style={styles.input}
          placeholderTextColor="rgba(255,255,255,0.3)"
          selectionColor="#FFFFFF"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
        />
        {rightIcon && (
          <Pressable onPress={onRightIcon} hitSlop={10} style={styles.eyeBtn}>
            <Feather name={rightIcon} size={18} color="rgba(255,255,255,0.5)" />
          </Pressable>
        )}
      </View>
    </View>
  );
});

interface PrimaryBtnProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  loadingLabel?: string;
}

function PrimaryBtn({ label, onPress, loading, disabled, loadingLabel }: PrimaryBtnProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.primaryBtn,
        (disabled || loading) && styles.primaryDisabled,
        pressed && !disabled && styles.pressed,
      ]}
      onPress={onPress}
      disabled={loading || disabled}
      accessibilityLabel={label}
      accessibilityRole="button"
    >
      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#000" size="small" />
          <Text style={styles.primaryBtnText}>{loadingLabel ?? label}</Text>
        </View>
      ) : (
        <Text style={styles.primaryBtnText}>{label}</Text>
      )}
    </Pressable>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
  logoWrap: {
    alignItems: "center",
    zIndex: 1,
  },
  hero: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "center",
    zIndex: 1,
  },
  headline: {
    fontFamily: "Inter_700Bold",
    fontSize: 36,
    color: "#FFFFFF",
    letterSpacing: -1.0,
    lineHeight: 42,
    marginBottom: 14,
  },
  subheadline: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    color: "rgba(255,255,255,0.55)",
    lineHeight: 23,
    marginBottom: 18,
  },
  pillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  pillLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.35)",
    letterSpacing: 0.3,
  },
  pillDot: {
    color: "rgba(255,255,255,0.2)",
    fontSize: 13,
  },
  authButtons: {
    paddingHorizontal: 24,
    gap: 10,
    zIndex: 1,
  },
  authBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 52,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  authBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
  },
  demoLink: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "rgba(255,255,255,0.38)",
    textAlign: "center",
    paddingVertical: 4,
  },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 4,
  },
  trustText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.28)",
    flexShrink: 1,
  },
  terms: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.22)",
    textAlign: "center",
    lineHeight: 16,
    marginTop: 2,
  },
  termsLink: {
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.38)",
  },
  welcomeError: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.6)",
    textAlign: "center",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    color: "rgba(255,255,255,0.7)",
  },

  // Panel
  panelOuter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    top: "30%",
    backgroundColor: "#0A0A0A",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    zIndex: 10,
    overflow: "hidden",
  },
  panel: {
    padding: 24,
    gap: 4,
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  panelTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: "#FFFFFF",
    letterSpacing: -0.3,
    flex: 1,
    textAlign: "center",
  },
  switchLink: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: "rgba(255,255,255,0.5)",
  },
  panelSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "rgba(255,255,255,0.5)",
    lineHeight: 20,
    marginBottom: 12,
  },
  inputWrap: {
    gap: 6,
    marginTop: 10,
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
  inputFocused: {
    borderColor: "rgba(255,255,255,0.35)",
    backgroundColor: "rgba(255,255,255,0.09)",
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
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 16,
  },
  divider: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  dividerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.3)",
  },
  error: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "rgba(255,255,255,0.65)",
    marginTop: 8,
  },
  legalSmall: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    color: "rgba(255,255,255,0.28)",
    textAlign: "center",
    marginTop: 12,
  },
  legalLink: {
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.44)",
  },
  resendBtn: {
    alignItems: "center",
    marginTop: 14,
  },
  resendText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "rgba(255,255,255,0.4)",
  },
  forgotBtn: {
    alignItems: "center",
    marginTop: 12,
  },
  forgotText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "rgba(255,255,255,0.4)",
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
  biometricBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    marginBottom: 2,
  },
  biometricBtnText: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: "#000000",
    letterSpacing: -0.2,
  },
  dividerRowWelcome: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 4,
  },
  welcomeOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
  },
  welcomeOverlayText: {
    fontFamily: "Inter_700Bold",
    fontSize: 30,
    color: "#FFFFFF",
    letterSpacing: -0.5,
  },
});
