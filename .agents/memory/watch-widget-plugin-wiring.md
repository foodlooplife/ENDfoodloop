---
name: Watch/Widget native plugin wiring (FoodLoop)
description: How watchOS + WidgetKit + WidgetBridge native sources get into the EAS build; non-obvious activation steps.
---

The FoodLoop Watch app, WidgetKit extension, and WidgetBridge RN native module are
all activated by ONE master config plugin `plugins/withFoodLoopWidgets.ts`
(App Group → Widget extension → Watch extension → WidgetBridge module).

**Two non-obvious gotchas, neither caught by typecheck or bundle:**

1. `plugins/withWatchExtension.ts` adds Watch sources via a HARDCODED
   `WATCH_SOURCE_FILES` array — it does NOT auto-discover `targets/FoodLoopWatch/*.swift`.
   A new Watch Swift file silently won't compile into the Watch target unless you
   add its filename to that array.

2. The master `withFoodLoopWidgets` plugin must be listed in `app.json`
   `expo.plugins`. If it's missing, the entire native chain (Watch app, widgets,
   `WidgetBridgeModule.swift`/`.m`) is never applied during prebuild and any
   feature depending on it is dead code — even though the source files exist.

**Why:** these are prebuild-time config plugins; failures are invisible until you
actually run a native EAS build, which the web preview never does.
