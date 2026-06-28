import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import {
  useRegisterPushToken,
  useSendTestNotification,
  useTriggerReminder,
  useUnregisterPushToken,
} from "@workspace/api-client-react";

// Foreground presentation: show the banner + list and play a sound, but don't
// touch the app badge. Set once at module scope (expo-notifications requirement).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PushStatus =
  | "unsupported" // web or simulator — no real push delivery
  | "undetermined"
  | "denied"
  | "granted";

function resolveProjectId(): string | undefined {
  return (
    Constants?.expoConfig?.extra?.eas?.projectId ??
    // easConfig is present in EAS/dev builds.
    (Constants as unknown as { easConfig?: { projectId?: string } })?.easConfig
      ?.projectId
  );
}

const isSupported = Platform.OS !== "web" && Device.isDevice;

/**
 * Drives push-notification registration and the demonstrable trigger paths.
 *
 * Registration is gated by the caller on the user's reminder consent. Real
 * delivery only works on a native/EAS build (not the web preview / simulator),
 * so on unsupported platforms everything degrades to a graceful no-op.
 */
export function usePushNotifications() {
  const [status, setStatus] = useState<PushStatus>(
    isSupported ? "undetermined" : "unsupported",
  );
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const registerMutation = useRegisterPushToken();
  const unregisterMutation = useUnregisterPushToken();
  const testMutation = useSendTestNotification();
  const reminderMutation = useTriggerReminder();

  // Surface the current OS permission state on mount (native only).
  useEffect(() => {
    if (!isSupported) return;
    let alive = true;
    Notifications.getPermissionsAsync()
      .then((p) => {
        if (!alive) return;
        setStatus(p.granted ? "granted" : p.canAskAgain ? "undetermined" : "denied");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Ask for permission, mint the Expo push token and persist it server-side.
  const register = useCallback(async (): Promise<PushStatus> => {
    if (!isSupported) {
      setStatus("unsupported");
      return "unsupported";
    }
    setBusy(true);
    try {
      let perm = await Notifications.getPermissionsAsync();
      if (!perm.granted && perm.canAskAgain) {
        perm = await Notifications.requestPermissionsAsync();
      }
      if (!perm.granted) {
        const next: PushStatus = perm.canAskAgain ? "undetermined" : "denied";
        setStatus(next);
        return next;
      }

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "Standard",
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }

      const projectId = resolveProjectId();
      const tokenData = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined,
      );
      const expoToken = tokenData.data;
      setToken(expoToken);

      await registerMutation.mutateAsync({
        data: {
          token: expoToken,
          platform: Platform.OS === "ios" ? "ios" : "android",
          deviceName: Device.deviceName ?? undefined,
        },
      });

      setStatus("granted");
      return "granted";
    } catch {
      // Most common cause in dev: no EAS projectId, so getExpoPushTokenAsync
      // can't mint a token. Treat as undetermined rather than crashing.
      return isSupported ? "undetermined" : "unsupported";
    } finally {
      setBusy(false);
    }
  }, [registerMutation]);

  // Disable this device's token server-side (consent withdrawn). Best-effort.
  const unregister = useCallback(async () => {
    if (!token) return;
    try {
      await unregisterMutation.mutateAsync({ data: { token } });
    } catch {
      // ignore — token may already be gone
    }
  }, [token, unregisterMutation]);

  const sendTest = useCallback(async () => {
    return testMutation.mutateAsync();
  }, [testMutation]);

  const triggerReminder = useCallback(
    async (kind: "checkin" | "daily_plan") => {
      return reminderMutation.mutateAsync({ data: { kind } });
    },
    [reminderMutation],
  );

  return {
    isSupported,
    status,
    token,
    busy,
    register,
    unregister,
    sendTest,
    triggerReminder,
  };
}
