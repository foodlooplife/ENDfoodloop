import { useEffect, useRef } from "react";
import { useAuth } from "@clerk/expo";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useFoodLoop } from "@/context/FoodLoopContext";

/**
 * Auto-registers this device for push notifications once the user is signed in,
 * hydrated and has opted into reminder pushes (consent block "I"). Runs at most
 * once per app session via a ref guard so it doesn't re-prompt on every render.
 * No UI; the manual controls live in app/notifications.tsx.
 */
export function PushRegistration() {
  const { isSignedIn } = useAuth();
  const { hydrated, consents } = useFoodLoop();
  const { isSupported, register } = usePushNotifications();
  const attempted = useRef(false);

  const reminderConsent = consents.find((c) => c.id === "I")?.enabled ?? false;

  useEffect(() => {
    if (attempted.current) return;
    if (!isSignedIn || !hydrated || !isSupported) return;
    if (!reminderConsent) return;
    attempted.current = true;
    register().catch(() => {});
  }, [isSignedIn, hydrated, isSupported, reminderConsent, register]);

  return null;
}
