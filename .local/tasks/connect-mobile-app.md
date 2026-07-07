# FoodLoop Connect — Mobile App Experience

## What & Why
Build the FoodLoop Connect experience in the Expo app: a private, Instagram-like health community layer that looks and feels exactly like the attached reference image (`@assets/image_1783276118074.png`) but translated into FoodLoop's strict monochrome Apple-premium style. Connect is reachable from Today, the Floating Action Button, Profile, and the Pillar screens — it is **not** a new bottom-navigation tab.

**CRITICAL USER OVERRIDE:** The existing bottom navigation must stay exactly as it is today (Heute / Loop / Discover / Twin / Coach / Pillars / Shop / Profile). Do NOT restructure it to the spec's Today/Fuel/Move/Recover/Mind. Ignore spec section 2's nav layout — keep the current nav. Connect Home is a pushed screen, opened from the entry points below.

This consumes the typed hooks from the Connect backend for all real behavior (friends, posts, visibility, verification, feed). Existing Connect scaffolding (`components/connect/*`, `useConnectStore`, feed client) should be consolidated and upgraded, not duplicated. Everything the user can tap must do something real — no dead buttons.

## Done looks like
- A polished **Connect entry card on the Today screen** shows 2–3 relevant, real impulses (a friend's activity, a verified creator tip matching today's state, a challenge that fits today's score) with an "Open Connect" CTA.
- The **Floating Action Button** gains a Connect entry (Share progress / Open Connect) alongside existing quick actions.
- **Connect Home** matches the reference image: a top bar (title + search/notifications), a horizontal **Stories row** of circular rings, a feed-tab strip **Friends · For You · Creators · Challenges**, high-quality Instagram-style **feed cards**, and a floating **create** button.
- **Feed tabs** behave correctly against the backend: Friends shows only friends' content; For You is the personalized/ranked feed; Creators shows only verified public content (filterable by pillar); Challenges shows relevant challenges.
- **Feed cards** show avatar, name, @username, verification badge (subtle monochrome, not a cheap blue check), timestamp, pillar tag, media/score card, caption, FoodLoop reactions (Strong/Inspiring/Let's go/Helpful/Proud/Support), comments, save, internal share, report, and a subtle visibility hint. No public follower/like-dominant numbers.
- **Add friends by @username**: search, send request, states (Add / Request sent / Friends), block; a **Friend Requests** screen for received/sent with accept/reject.
- **Create Post flow**: choose share type → medium → caption → pillar → visibility → preview → publish. Normal users only see Friends/Selected friends/Private; if they attempt public, they get the "verified creators only" message with an "Apply for verification" CTA. A privacy reminder appears when health details are shared.
- **Connect profiles**: own profile (with private-only counts, saved posts, own challenges, application status), other normal profiles (no public numbers, Add Friend, content only if friends), and verified profiles (badge, category, Follow, public content) — all matching the reference profile screen adapted to monochrome.
- **Verification (creator) application** form is reachable from Profile / Connect settings / the public-post attempt, submits to the backend, and shows live status.
- **Connect settings**: privacy, friend requests, score sharing, blocked users; DMs present as a structural "coming soon" entry per spec.
- **Pillar screen embeds**: each pillar (Fuel/Move/Recover/Mind) shows a subtle Connect strip (friends' relevant activity / verified tip / share / join a matching challenge) that deep-links into Connect.
- **Stories** are viewable (tap a ring → auto-advancing viewer) and creatable for friends/selected friends; verified accounts can post public stories.
- Strictly monochrome (g1–g7); Reanimated/SVG/Blur only; every animation respects `useReducedMotion`; SVG def ids via `useId`. No dead controls anywhere.

## Out of scope
- All backend/server changes and the API contract (delivered by the Connect Backend Foundation task; this task consumes the generated hooks).
- The Admin review dashboard (separate task).
- Reels and full Direct Messaging (DMs are a structural "coming soon" entry only).
- Real media capture/transcoding beyond the existing media-picker/object-storage patterns already in the app.

## Steps
1. **Consolidate scaffolding & entry points** — Turn the existing Connect components into the single Connect Home experience opened from Today, the FAB, Profile, and Pillar screens (not a bottom tab). Keep the current bottom navigation untouched.
2. **Connect Home shell** — Build the top bar, Stories row, the Friends/For You/Creators/Challenges tab strip, and the floating create button, laid out to match the reference image in monochrome premium style.
3. **Feed cards & tabs** — Implement the high-quality feed card and wire each tab to the correct backend feed endpoint with correct scoping, verification badges, FoodLoop reactions, comments, save, internal share, report, and visibility hints.
4. **Friends by username** — Build username search, friend-request send/accept/reject/remove, block, and the Friend Requests screen, all backed by the API with correct button states.
5. **Create Post flow** — Build the multi-step create flow with visibility options gated by verification status, the "verified creators only" upsell for normal users attempting public, and the health-data privacy reminder.
6. **Profiles** — Build own / other-normal / verified profile variants honoring the "no public numbers" rule and correct content visibility.
7. **Verification application & settings** — Build the creator application form + status view and the Connect settings (privacy, requests, score sharing, blocked users, DMs coming-soon).
8. **Today card, FAB, pillar embeds** — Build the Today Connect card, the FAB Connect action, and the per-pillar Connect strips, each showing real, context-relevant impulses and deep-linking into Connect.
9. **Stories** — Implement the story viewer (auto-advancing) and basic story creation with the correct friends/verified visibility rules.
10. **Polish & verify** — Haptics, reaction animations, smooth sheets, reduced-motion handling; restart the Expo workflow before typechecking (typed routes), then run app typecheck and verify the iOS bundle compiles.

## Architectural constraints
- Bottom navigation stays exactly as-is — Connect is never a bottom tab.
- Strict monochrome (g1–g7); no color tints; badges must be subtle monochrome.
- Reanimated/SVG/Gradient/Blur only; respect `useReducedMotion`; SVG def ids via `useId`.
- No dead buttons — every rendered control performs a real action.
- Restart the Expo workflow before typecheck so expo-router regenerates route types; verify via typecheck + bundle, not web screenshots (LaunchSequence blanks reloads).

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/community.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/components/connect/Feed.tsx`
- `artifacts/health-coach/components/connect/PostCard.tsx`
- `artifacts/health-coach/components/connect/StoriesRow.tsx`
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx`
- `artifacts/health-coach/components/connect/CommentsSheet.tsx`
- `artifacts/health-coach/components/connect/SharePrivacySheet.tsx`
- `artifacts/health-coach/components/connect/parts.tsx`
- `artifacts/health-coach/hooks/useConnectStore.ts`
- `artifacts/health-coach/hooks/useServerFeed.ts`
- `artifacts/health-coach/lib/connectClient.ts`
- `artifacts/health-coach/lib/communityClient.ts`
- `artifacts/health-coach/lib/feed.ts`
- `artifacts/health-coach/lib/community.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/constants/colors.ts`
