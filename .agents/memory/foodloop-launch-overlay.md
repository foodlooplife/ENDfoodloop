---
name: FoodLoop launch overlay vs screenshots
description: Why every fresh web screenshot of FoodLoop shows the launch wordmark, not the screen underneath.
---

`LaunchSequence` is mounted once as a root sibling and overlays the whole app for ~2.3s on every cold mount (fade-in then fade-out, self-unmounts via a `gone` state).

**Why this matters:** the screenshot tool loads a fresh web page each time, so it almost always captures *during* that 2.3s window — every screenshot of `/`, `/score-detail`, `/onboarding`, etc. shows the FoodLoop wordmark/light-field overlay rather than the actual screen. This is expected, not a bug.

**How to verify underlying screens:** don't rely on a single fresh-load screenshot. Either confirm via typecheck + code review, or capture after the overlay fades (in-app client-side navigation does NOT re-show it — only a full page reload/remount does). The overlay never blocks input after unmount, so it's not a functional problem.
