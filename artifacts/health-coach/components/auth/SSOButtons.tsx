import React, { useCallback, useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import { Feather } from "@expo/vector-icons";
import { useSSO } from "@clerk/expo";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { consumePendingRoute } from "@/lib/pendingRoute";

WebBrowser.maybeCompleteAuthSession();

function useWarmUpBrowser() {
  useEffect(() => {
    if (Platform.OS !== "android") return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);
}

export function SSOButtons({ onError }: { onError?: (msg: string) => void }) {
  useWarmUpBrowser();
  const c = useColors();
  const { startSSOFlow } = useSSO();
  const router = useRouter();

  const start = useCallback(
    async (strategy: "oauth_google" | "oauth_apple") => {
      try {
        const { createdSessionId, setActive } = await startSSOFlow({
          strategy,
          redirectUrl: AuthSession.makeRedirectUri(),
        });

        if (createdSessionId && setActive) {
          const target = (consumePendingRoute() ?? "/") as never;
          await setActive({
            session: createdSessionId,
            navigate: async ({ session }) => {
              if (session?.currentTask) return;
              router.replace(target);
            },
          });
        }
      } catch (err) {
        onError?.("Anmeldung fehlgeschlagen. Bitte erneut versuchen.");
        console.error(JSON.stringify(err, null, 2));
      }
    },
    [startSSOFlow, router, onError],
  );

  return (
    <View style={styles.wrap}>
      <Pressable
        style={({ pressed }) => [
          styles.btn,
          { borderColor: c.borderStrong, backgroundColor: c.surface },
          pressed && styles.pressed,
        ]}
        onPress={() => start("oauth_google")}
      >
        <Feather name="chrome" size={18} color={c.ink} />
        <Text style={[styles.btnText, { color: c.ink }]}>Mit Google fortfahren</Text>
      </Pressable>

      {Platform.OS !== "android" && (
        <Pressable
          style={({ pressed }) => [
            styles.btn,
            { borderColor: c.ink, backgroundColor: c.ink },
            pressed && styles.pressed,
          ]}
          onPress={() => start("oauth_apple")}
        >
          <Feather name="command" size={18} color="#FFFFFF" />
          <Text style={[styles.btnText, { color: "#FFFFFF" }]}>Mit Apple fortfahren</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  pressed: { opacity: 0.7 },
});
