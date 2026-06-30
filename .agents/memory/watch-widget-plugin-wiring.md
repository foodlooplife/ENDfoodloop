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

3. The RN bridge `WidgetBridgeModule.swift` + `.m` must physically exist under
   `modules/WidgetBridge/ios/` BEFORE prebuild. `withWidgetBridgeModule.ts` only
   `console.warn`s ("Source not found") when a file is missing — it does not fail
   the build. A missing native file ⇒ `NativeModules.WidgetBridgeModule` is
   undefined ⇒ `writeWidgetSnapshot` is a permanent silent no-op ⇒ the Home/Lock
   Screen widget shows a stale score all day, with nothing in JS to point at it.
   The native module logs failures via `os_log` (subsystem `life.foodloop.app`,
   category `WidgetBridge`) visible in Console.app even in Release — that is the
   intended diagnostic path, not the JS `__DEV__`-only warn.
