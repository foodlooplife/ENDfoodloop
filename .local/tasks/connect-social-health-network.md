# FoodLoop Connect — Social Health Network Redesign

## What & Why
Rebuild the Connect tab into a full Instagram-style Social Health Network — familiar social mechanics (feed, stories, reels, explore, profiles, clubs, events, challenges) but with every piece of content locked to sport, health, nutrition, recovery, and mindset. Users should feel: "This is where my health journey becomes social."

The existing `discover.tsx` (partner search / Loop-Match / bookings) and `community.tsx` (RPI leaderboard / Tandem / challenges) are absorbed and restructured into this new surface. The Loop-Match and partner-booking logic is preserved but rehoused inside the new Connect architecture.

## Done looks like
- The Connect tab has a new top bar ("FoodLoop Connect" + Search / Notifications / Messages icons) and a horizontal sub-tab strip: **For You · Following · Challenges · Clubs · Events**
- A scrollable **Stories row** sits below the top bar — circular avatar rings labeled with story types (Morning Score, Workout, Meal, Run, Recovery, Mind, Challenge, Event, Coach Tip) populated from demo data
- A **health-focused Feed** shows post cards with: avatar + name + post-type badge, a health stats card (metrics relevant to the post type), caption, and an action row (Like, Comment, Save, Share + FoodLoop-specific CTAs like "Ask Coach", "Add to Plan", "Join Challenge", "Book Event")
- Feed tabs filter correctly: For You shows all demo posts ranked by relevance; Following shows posts from followed demo users; Challenges shows challenge-progress posts; Clubs shows club-feed posts; Events shows event cards
- **Post types** all render correctly: `workout`, `run`, `gym_session`, `meal`, `recipe`, `recovery`, `sleep`, `mind`, `challenge`, `progress`, `biological_score`, `event`, `coach_tip`, `partner_post`
- A **floating + FAB** opens a bottom sheet: Post / Story / Workout Share / Run Share / Meal Share / Challenge Update / Event — with smart pre-filled suggestions (e.g. "You completed a workout. Share it?") based on today's context from FoodLoopContext
- A **Loop Reels** sub-screen (reachable from Explore or the nav) shows vertical full-screen health video cards with FoodLoop action CTAs (static placeholder cards in demo — no real video needed, just the UI shell)
- An **Explore** page shows a grid of categories (Trending Workouts, Healthy Meals, Run Clubs, Gym Sessions, Recovery Tips, Mind Sessions, Challenges, Events Near You, Coach Tips, Partner Offers) and a search bar
- **Clubs** tab shows club cards (FoodLoop Run Club Munich, Zone 2 Running Club, Prime Fitness Community, Longevity Circle Berlin, ACL Rehab Group) each with member count, joined status, and a club feed on tap
- **Events** tab shows event cards (Run Club, Gym Class, Nutrition Workshop, Recovery Session, Mindfulness Session) with Join / Save / Share / Add to Calendar actions
- **User profile** (reachable from posts) shows an Instagram-style header: avatar, name, username, bio, Followers/Following/Posts counts, health badges, streak, goal — and tabs: Posts / Reels / Stats / Challenges / Clubs / Saved
- **Privacy controls** on post creation: users choose what health data to expose (Only achievement / Selected stats / Full stats / Anonymous); routes and location data are never auto-shared
- **Partner posts** integrate with the existing `demoPartners` / Loop-Match data — partner cards in the feed link through to `app/partner/[id].tsx`
- The existing RPI leaderboard, Tandem, challenges, and booking flows (Gebucht / Empfehlen) remain accessible within the new structure (Challenges tab / Clubs tab / Following tab respectively)
- Full demo content: 8+ demo posts, 7 story types, 6 clubs, 6 events, all seeded deterministically (mulberry32 + hashStr per day) so the feed is stable across reloads
- Design is strictly **monochrome** (g1–g7 palette), Apple-quality, calm — not noisy; large media cards, rounded corners, clean action rows, glassmorphism card optionals via expo-blur

## Out of scope
- Real video upload or playback in Reels (placeholder card UI only)
- Real-time messaging (Messages icon is present but navigates to a "coming soon" placeholder)
- Real notifications (icon present, placeholder)
- Actual post creation with camera/media picker (Create sheet opens but submits a demo post only)
- Real follow/unfollow persistence beyond the session
- Backend/server changes — all data is client-side demo data in `lib/demoData.ts`
- Moderation backend — report/block buttons are UI-only with a toast confirmation
- Tier-gating with real paywall — premium indicators shown but no hard gate

## Steps

1. **Demo data layer** — Add a `connectData` section to `lib/demoData.ts`: `demoConnectPosts` (8–10 posts covering all post types, seeded names from PEER_ROSTER + demoPartners), `demoStories` (7 story items), `demoClubs` (6 clubs with member lists), `demoEvents` (6 events), `demoConnectProfiles` (3–4 user profiles). Define the `ConnectPost`, `ConnectStory`, `Club`, `ConnectEvent`, `ConnectProfile` types in `lib/types.ts`.

2. **Connect layout shell** — Rebuild `app/(tabs)/discover.tsx` as the new Connect root. Replace the existing sub-tab bar with the five-tab strip (For You / Following / Challenges / Clubs / Events). Add the new top bar header component with the FoodLoop wordmark on the left and Search / Notifications / Messages icons on the right. Keep the existing partner-map and Loop-Match logic accessible under a "Discover Partners" entry point within the For You tab or Clubs tab.

3. **Stories row component** — Build `components/connect/StoriesRow.tsx`: a horizontal `FlatList` of circular avatar rings. Each story item shows a category icon inside the ring, a short label beneath (name + type), and a "seen" state. Tapping opens a `StoryViewer` modal overlay that auto-advances through health stat cards (score, achievement, metric delta) and closes after the last slide or on swipe-down.

4. **Feed card components** — Build `components/connect/PostCard.tsx`: the full post card layout (avatar row, post-type badge, health stats card block matching the post type, caption, like/comment/save counts, action row). Build `components/connect/HealthStatsCard.tsx` as the type-specific metric display (e.g. workout → duration/volume/score impact; run → distance/pace/HR zone; meal → protein/calories/fuel impact; recovery → score/sleep/HRV). All strictly monochrome.

5. **Feed screen & tabs** — Implement the five feed views within discover.tsx: For You (all posts), Following (filtered to followed users), Challenges (challenge-type posts with progress bars), Clubs (club-feed posts grouped by club), Events (event cards). Each view is a `FlatList` of the relevant demo subset. Wire the Stories row above the For You feed only.

6. **Create FAB & bottom sheet** — Add a floating `+` button fixed above the tab bar. On press, open a bottom sheet listing content-type actions (Post / Story / Workout Share / Run Share / Meal Share / Challenge Update / Event). At the top of the sheet, show a context-aware suggestion card ("You completed a workout. Share it?") derived from `FoodLoopContext` (today's checkin/loggedMeals/fuelIntakes). Tapping any action creates a demo post, appends it to the local post list, and shows a success toast. The content must belong to at least one health category (Fuel / Move / Recover / Mind / Challenge / Event / Club / Coach / Partner / Progress) — enforce with a category picker before submission.

7. **Clubs tab** — Build `components/connect/ClubCard.tsx` and a `ClubDetail` screen (modal or stack push): club header (logo placeholder, name, category, member count, joined state), club feed (filtered posts), events list, and a Challenges section. Join/Leave toggles local state.

8. **Events tab** — Build `components/connect/EventCard.tsx`: event header image area (monochrome gradient placeholder), title, date/time, category badge, participant count, and action row (Join / Save / Share / Add to Calendar — last one is `expo-calendar` or a no-op toast on web). Tapping Join toggles joined state and shows a confirmation toast.

9. **Loop Reels screen** — Add `app/reels.tsx` (modal stack). Render a vertical `FlatList` with `pagingEnabled` showing health-reel placeholder cards (monochrome gradient background, title, category, description, a FoodLoop action CTA button, and like/save/share buttons on the right side — Instagram Reels layout). Link to this screen from an "Loop Reels" chip in Explore.

10. **Explore screen** — Add `components/connect/ExploreGrid.tsx` inside the Explore view (accessible via the Search icon in the top bar). Show a 2-column grid of category tiles and a search bar. Search input filters across posts, clubs, events, and partners using existing demo data. Tapping a category scrolls the For You feed to that category.

11. **Connect user profile** — Add `app/connect-profile/[id].tsx` (modal stack). Instagram-style header: avatar, display name, username, bio, Followers/Following/Posts stats (demo), health badges (streak/goal/challenge), and tab strip (Posts / Stats / Challenges / Clubs / Saved). Posts tab shows a 3-column grid of post thumbnails (monochrome gradient tiles). Link profile taps from PostCard avatars.

12. **Privacy share sheet** — Build `components/connect/SharePrivacySheet.tsx`: a bottom sheet that appears before any post goes "public", presenting radio options (Only achievement / Selected stats / Full stats / Anonymous) and per-metric toggles for location-sensitive post types (distance yes/no, route yes/no, HR yes/no, Score impact yes/no). Location and route data are always OFF by default.

13. **Social interactions wiring** — Wire Like (toggle heart + optimistic count), Save (toggle bookmark), and Follow (toggle button label) as local state in a `useConnectStore` custom hook (no persistence needed beyond session). Comment tap opens a `CommentsSheet` bottom sheet with demo comments and a reply input (submit appends locally). Report/Block shows a toast and hides the post from the feed. FoodLoop-specific actions (Ask Coach → navigate to `/coach?intent=ask`, Add to Plan → shows a confirmation toast, Join Challenge → toggles joined state in the demo challenge list, Book Event → navigates to `app/book.tsx` with partner context).

14. **Integrate existing features** — Ensure the existing Loop-Match / partner discovery, Gebucht bookings, and Empfehlen recommendation form remain accessible: Loop-Match hero appears as a pinned card in the For You feed when a strong match exists today; Gebucht is linked from the user's own profile (bookings tab or a "Meine Buchungen" row); Empfehlen is accessible from the Clubs tab footer. The existing `community.tsx` RPI leaderboard and Tandem streak are surfaced in a "Meine Community" section within the Following tab.

15. **Polish & animations** — Apply `tapFeedback()` haptics on all action buttons. Heart-like animation (scale pulse via Reanimated). Story ring opening animation (scale-in modal). Bottom sheet smooth slide-up (existing sheet pattern). Respect `useReducedMotion` throughout. All surfaces strictly monochrome (g1–g7). Post-type badge uses a small Feather icon + category label in a pill.

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/community.tsx`
- `artifacts/health-coach/components/connect/parts.tsx`
- `artifacts/health-coach/components/connect/Feed.tsx`
- `artifacts/health-coach/components/connect/Gebucht.tsx`
- `artifacts/health-coach/components/connect/Empfehlen.tsx`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/community.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
