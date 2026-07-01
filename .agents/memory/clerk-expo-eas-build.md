---
name: @clerk/expo EAS iOS build fix
description: How to fix "no such module 'ClerkExpo'" and spm.rb nil crashes for @clerk/expo 3.x + RN 0.81 + Expo SDK 54 EAS builds.
---

# @clerk/expo 3.x EAS iOS Build Fix

## Root Cause Chain

1. `ClerkExpo.podspec` (inside `@clerk/expo/ios/`) calls `spm_dependency` to pull `ClerkKit` + `ClerkKitUI` from `https://github.com/clerk/clerk-ios.git` (version `1.2.6`).
2. React Native's `scripts/cocoapods/spm.rb` `apply_on_post_install` looks up the target by pod name: `project.targets.find { |t| t.name == "ClerkExpo" }`.
3. In Expo SDK 54 / RN 0.81, `@clerk/expo` modules are compiled **inside `ExpoModulesCore`**, not as a standalone `ClerkExpo` pod target. The lookup returns **nil**.
4. Unpatched spm.rb calls `target.build_configurations.each` on nil → **crash**.
5. With a plain `return if target.nil?` guard: no crash, but `ClerkKit`/`ClerkKitUI` are **never linked** → `ClerkNativeBridge.swift` can't compile → **"no such module 'ClerkExpo'"** at Xcode build time.

## Fix: `plugins/withSpmNilFix.ts`

Three-part config plugin (loaded via `plugins/withSpmNilFix.js` tsx/cjs bridge):

### Part A — spm.rb patch (TWO locations)

**A1** `add_spm_to_target`: when target is nil, fall back to `ExpoModulesCore` instead of returning. This ensures `ClerkKit`/`ClerkKitUI` are added to `ExpoModulesCore` even when `ClerkExpo` has no standalone target.

```ruby
if target.nil?
  target = project.targets.find { |t| t.name == 'ExpoModulesCore' }
  return if target.nil?
end
```

**A2** `apply_on_post_install` SWIFT_INCLUDE_PATHS workaround: same `ExpoModulesCore` fallback before `target.build_configurations.each`.

Use **sentinel strings** (`# [spmfix-A1]`, `# [spmfix-A2]`) — NOT the Ruby guard text itself — to detect already-patched files, since the guard text is dynamic.

### Part B — `withXcodeProject`

Sets `SWIFT_INCLUDE_PATHS` on all build configurations in `FoodLoop.xcodeproj` directly:
```
"$(inherited) ${SYMROOT}/${CONFIGURATION}${EFFECTIVE_PLATFORM_NAME}/ $(BUILT_PRODUCTS_DIR)"
```
Belt-and-suspenders so the module is findable regardless of CocoaPods xcconfig ordering.

### Part C — Podfile post_install injection

Injects SWIFT_INCLUDE_PATHS for the Pods project too. **Must inject INTO the existing `react_native_post_install` block** — CocoaPods does NOT allow multiple `post_install` blocks. Inject before `    )\n  end\nend`.

### Part D — iOS deployment target 17.0

`@clerk/expo`'s OWN `app.plugin.js` (`withClerkExpo`) bumps `ios.deploymentTarget` to 17.0 (in `Podfile.properties.json`) and `IPHONEOS_DEPLOYMENT_TARGET` to 17.0 (in the xcodeproj) because ClerkExpo's pod requires iOS 17. **If `@clerk/expo` is NOT in app.json `plugins`, that plugin never runs** and the target stays at Expo's default 15.1. An app at 15.1 embedding iOS-17 frameworks (ClerkKit/ClerkKitUI) risks dyld crashes at runtime + App Store processing rejection. `withSpmNilFix` Part D replicates the deployment-target bump (Podfile.properties.json + xcodeproj) WITHOUT registering the full Clerk plugin (which would also add a Sign-in-with-Apple entitlement — a provisioning side effect we don't want unless Apple sign-in is actually used).

## Refined Root Cause (RN 0.81 / Xcode iOS 26 SDK)

`spm_dependency` **IS** defined (`react_native_pods.rb:316` → `SPM.dependency`) and ClerkExpo.podspec **does** call it (guarded by `if defined?(spm_dependency)`, else `raise`). So registration happens. The real bug: `spm.rb`'s `clean_spm_dependencies_from_target` deletes ALL `XCRemoteSwiftPackageReference` from the root but leaves dangling `XCSwiftPackageProductDependency` refs on pod targets; `add_spm_to_target` re-adds the package with a NEW uuid, so the dedup check `r.package == pkg` never matches the dangling refs → duplicate/broken links. Also the podspec's requirement uses Ruby **symbol** keys `{ :kind => 'exactVersion', :version => '1.2.6' }` which some xcodeproj/Xcode versions mis-serialise. Part C now runs DIRECTLY in the injected post_install: delete stale ClerkKit/ClerkKitUI product deps on the ClerkExpo target, ensure the package ref exists with **string-keyed** requirement, re-add fresh product deps, set SWIFT_INCLUDE_PATHS on ClerkExpo, all wrapped in begin/rescue with `[SpmFix]` puts logging for build-log visibility.

## Common Pitfalls

- `${SYMROOT}` in a JS template literal crashes with `ReferenceError` → escape as `\${SYMROOT}`.
- Appending a second `post_install do` block → `[!] Specifying multiple post_install hooks is unsupported`.
- Setting `SWIFT_INCLUDE_PATHS` as a Ruby Array instead of String → may not apply correctly in all CocoaPods versions; use a plain string.
- `withXcodeProject` only modifies `FoodLoop.xcodeproj`, not `Pods.xcodeproj` → also inject via Podfile post_install for full coverage.
- The `.js` bridge (`require("tsx/cjs"); module.exports = require("./withSpmNilFix.ts").default`) is what EAS actually runs. Both `.ts` AND `.js` are committed; EAS uses `.js` which dynamically loads `.ts` via tsx.

**Why:** `@clerk/expo` uses SPM for the Clerk iOS SDK. RN's spm.rb must link those packages but can't find the pod target when Expo SDK 54 merges modules into ExpoModulesCore.
