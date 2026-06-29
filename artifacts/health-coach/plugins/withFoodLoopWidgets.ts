// withFoodLoopWidgets — Master Expo Config Plugin
// Orchestriert alle nativen iOS-Widget- und Watch-Erweiterungen:
//   1. App Group-Entitlement für den geteilten Datenspeicher
//   2. WidgetKit-Extension (Home- und Lock-Screen-Widgets)
//   3. watchOS App (Score am Ziffernblatt + Komplikationen)
//   4. WidgetBridge Native Module (JS → UserDefaults → WidgetCenter)
//
// Wird durch `expo prebuild` ausgeführt, das EAS Build automatisch aufruft.
// Erfordert einen nativen EAS-Build — läuft NICHT im Web-Preview.

import { ConfigPlugin, createRunOncePlugin } from "@expo/config-plugins";
import { withAppGroup } from "./withAppGroup";
import { withWidgetExtension } from "./withWidgetExtension";
import { withWatchExtension } from "./withWatchExtension";
import { withWidgetBridgeModule } from "./withWidgetBridgeModule";

export interface FoodLoopWidgetsOptions {
  /** Set to false to skip the Watch extension (widgets only). Default: true. */
  enableWatch?: boolean;
  /** Set to false to skip the Widget extension (watch only). Default: true. */
  enableWidgets?: boolean;
}

const withFoodLoopWidgets: ConfigPlugin<FoodLoopWidgetsOptions | void> = (
  config,
  options = {}
) => {
  const { enableWatch = true, enableWidgets = true } = options ?? {};

  // 1. App Group entitlement on the main app
  config = withAppGroup(config);

  // 2. WidgetKit extension
  if (enableWidgets) {
    config = withWidgetExtension(config);
  }

  // 3. watchOS app + complications
  if (enableWatch) {
    config = withWatchExtension(config);
  }

  // 4. Native WidgetBridge module (writes snapshot → shared UserDefaults → reloads widgets)
  config = withWidgetBridgeModule(config);

  return config;
};

export default createRunOncePlugin(withFoodLoopWidgets, "withFoodLoopWidgets", "1.0.0");
