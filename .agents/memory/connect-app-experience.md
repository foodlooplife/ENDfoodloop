---
name: Connect app-experience layer
description: How the in-app "Connect" private health community is surfaced and gated in the Expo app.
---

Connect is an Instagram-like PRIVATE health community layer inside the FoodLoop Expo app, strictly monochrome.

- **Connect Home is a PUSHED screen** at route `/connect`, NOT a bottom tab. The bottom nav must stay exactly as-is — never add a Connect tab. All Connect subroutes (`/connect-compose`, `/connect-friends`, `/connect-requests`, `/connect-verification`, `/connect-settings`, `/connect-profile/[id]`) are registered in the authed guard block of `app/_layout.tsx`.
- **Entry points** (all `router.push("/connect")`): Today card + community quick-action, QuickAddFAB connect action, Profile ControlRow ("Connect öffnen", was `/community`), and the shared Pillar header (`PillarHeroShell` `PillarScreenHeader`) — a `users` icon button next to the share button, so one edit covers all four pillars.

**Why:** the product spec forbids changing bottom navigation; Connect must be discoverable but not a primary tab.

**How to apply:** when adding new Connect surfaces, push the route; never register it as a tab. Reuse generated `@workspace/api-client-react` hooks for all behavior (no dead buttons).

**Privacy hard rules:** verification badge is subtle monochrome only; NEVER render public follower/like/post counts anywhere in the app. Post visibility public/followers is gated behind `isVerified && publicPostingEnabled` (server re-checks too).

**Gotcha:** generated query hooks that pass `query: { enabled }` also REQUIRE an explicit `queryKey` (e.g. `getListConnectFriendsQueryKey()`), or typecheck fails with TS2741. Subagents often omit this.
