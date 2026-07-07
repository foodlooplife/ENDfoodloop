# Fix: Coach-Eingabe hinter Tab-Leiste

## What & Why
The AI Coach text input is hidden behind the absolute-positioned tab bar. The composer's `paddingBottom` only accounts for the safe-area inset but not the tab bar height, so the input field and quick-reply chips are unreachable.

## Done looks like
- The text input and quick-reply row in the Coach tab are fully visible above the tab bar on all iOS devices (with and without home indicator).
- Tapping the input opens the keyboard without the tab bar overlapping it.
- `KeyboardAvoidingView` (or equivalent) keeps the composer above the keyboard when it's open.
- No visual regression on web or Android.

## Out of scope
- Redesigning the Coach screen layout beyond fixing the overlap.
- Changing the tab bar style or position.

## Steps
1. **Measure tab bar height** — use `useBottomTabBarHeight()` from `@react-navigation/bottom-tabs` (already a transitive dependency via expo-router) in `app/(tabs)/coach.tsx` to get the real rendered tab bar height instead of relying solely on `insets.bottom`.
2. **Fix composer padding** — replace the `bottomPad` constant with `tabBarHeight` (from `useBottomTabBarHeight()`) so the composer `paddingBottom` clears the tab bar correctly on all devices and safe-area sizes. Guard with a try/catch or conditional in case the hook isn't available outside a tab navigator (e.g. web fallback).
3. **Verify keyboard avoidance** — ensure the outer container uses `KeyboardAvoidingView` with `behavior="padding"` so the composer lifts above the keyboard when it appears, and the `keyboardVerticalOffset` accounts for any top insets.
4. **Check other tabs** — quickly verify that Today, Pillars, Connect, and Profile don't have the same overlap issue, and apply the same fix pattern where needed.

## Relevant files
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
