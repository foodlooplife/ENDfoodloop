// withAppGroup — Expo Config Plugin
// Adds the App Group entitlement to the main iOS app target.
// The App Group is used to share the score snapshot with the Widget and Watch extensions.

import {
  ConfigPlugin,
  withEntitlementsPlist,
} from "@expo/config-plugins";

const APP_GROUP_ID = "group.life.foodloop.app";

export const withAppGroup: ConfigPlugin = (config) => {
  return withEntitlementsPlist(config, (mod) => {
    const existing: string[] =
      (mod.modResults["com.apple.security.application-groups"] as string[]) ?? [];
    if (!existing.includes(APP_GROUP_ID)) {
      mod.modResults["com.apple.security.application-groups"] = [
        ...existing,
        APP_GROUP_ID,
      ];
    }
    return mod;
  });
};
