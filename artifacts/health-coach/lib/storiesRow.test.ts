// Unit tests for StoriesRow navigation logic.
//
// Guards the contracts that are easy to break silently:
//   1. An unseen story (neither data.seen nor in seenIds) → "open-viewer"
//   2. A story pre-marked seen in data → "navigate-to-profile"
//   3. A story that becomes seen in the current session (seenIds) → "navigate-to-profile"
//   4. connectProfilePath always builds the correct route for the given authorId
//   5. markStoryAsSeen is pure — does not mutate the original set
//   6. The close+navigate state machine (makeCloseIntent / resolvePendingNav):
//      - Viewer author tap → intent carries the correct authorId
//      - X button / last-slide → no navigation intent
//      - resolvePendingNav yields the correct push path and clears the ref
//      - Two stories open in sequence → push target is always the active story
//   7. Full round-trip: unseen → open viewer → mark seen → subsequent row tap → profile
//
// Run with: pnpm --filter @workspace/health-coach run test

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ConnectStory } from "./types";
import {
  connectProfilePath,
  isStorySeen,
  makeCloseIntent,
  markStoryAsSeen,
  resolvePendingNav,
  storyTapAction,
} from "./storiesRowUtils";

// ---------- fixtures ----------

function mkSlide(id: string) {
  return {
    id,
    headline: `Headline ${id}`,
    subtext: `Subtext ${id}`,
    icon: "activity",
  };
}

function mkStory(overrides: Partial<ConnectStory> = {}): ConnectStory {
  return {
    id: "story-1",
    authorId: "partner-42",
    authorName: "Maria Schmidt",
    initial: "M",
    type: "score",
    typeLabel: "Score-Update",
    seen: false,
    slides: [mkSlide("sl-1")],
    ...overrides,
  };
}

const EMPTY_SEEN = new Set<string>();

// ---------- isStorySeen ----------

test("isStorySeen: story with seen=false and absent from seenIds → false", () => {
  const story = mkStory({ seen: false });
  assert.equal(isStorySeen(story, EMPTY_SEEN), false);
});

test("isStorySeen: story with seen=true → true regardless of seenIds", () => {
  const story = mkStory({ seen: true });
  assert.equal(isStorySeen(story, EMPTY_SEEN), true);
  assert.equal(isStorySeen(story, new Set(["other-id"])), true);
});

test("isStorySeen: story with seen=false but id present in seenIds → true", () => {
  const story = mkStory({ id: "story-x", seen: false });
  const seenIds = new Set(["story-x"]);
  assert.equal(isStorySeen(story, seenIds), true);
});

test("isStorySeen: seenIds contains a different id → still false", () => {
  const story = mkStory({ id: "story-a", seen: false });
  const seenIds = new Set(["story-b"]);
  assert.equal(isStorySeen(story, seenIds), false);
});

// ---------- storyTapAction ----------

test("storyTapAction: unseen story → open-viewer", () => {
  const story = mkStory({ seen: false });
  assert.equal(storyTapAction(story, EMPTY_SEEN), "open-viewer");
});

test("storyTapAction: data-seen story → navigate-to-profile", () => {
  const story = mkStory({ seen: true });
  assert.equal(storyTapAction(story, EMPTY_SEEN), "navigate-to-profile");
});

test("storyTapAction: session-seen story → navigate-to-profile", () => {
  const story = mkStory({ id: "story-99", seen: false });
  const seenIds = new Set(["story-99"]);
  assert.equal(storyTapAction(story, seenIds), "navigate-to-profile");
});

// ---------- connectProfilePath ----------

test("connectProfilePath: builds correct route for a given authorId", () => {
  assert.equal(connectProfilePath("partner-42"), "/connect-profile/partner-42");
  assert.equal(connectProfilePath("user-7"), "/connect-profile/user-7");
});

test("connectProfilePath: two different authorIds produce two different paths", () => {
  const p1 = connectProfilePath("abc");
  const p2 = connectProfilePath("xyz");
  assert.notEqual(p1, p2);
});

// ---------- markStoryAsSeen ----------

test("markStoryAsSeen: adds the id to a copy of the set", () => {
  const original = new Set(["a", "b"]);
  const result = markStoryAsSeen(original, "c");
  assert.ok(result.has("c"));
  assert.ok(result.has("a"));
  assert.ok(result.has("b"));
  assert.equal(result.size, 3);
});

test("markStoryAsSeen: does not mutate the original set", () => {
  const original = new Set(["a"]);
  markStoryAsSeen(original, "b");
  assert.equal(original.size, 1);
  assert.ok(!original.has("b"));
});

test("markStoryAsSeen: adding an already-present id is idempotent", () => {
  const original = new Set(["a"]);
  const result = markStoryAsSeen(original, "a");
  assert.equal(result.size, 1);
});

// ---------- makeCloseIntent — viewer author-tap vs. X-button ----------

test("makeCloseIntent: author tap with authorId → intent carries that authorId", () => {
  const intent = makeCloseIntent("partner-42");
  assert.deepEqual(intent, { authorId: "partner-42" });
});

test("makeCloseIntent: X button (no authorId) → null intent (no navigation)", () => {
  assert.equal(makeCloseIntent(undefined), null);
});

test("makeCloseIntent: different stories produce different intents", () => {
  const intentA = makeCloseIntent("author-alpha");
  const intentB = makeCloseIntent("author-beta");
  assert.notDeepEqual(intentA, intentB);
});

// ---------- resolvePendingNav — post-animation push target ----------

test("resolvePendingNav: null pending → no push (plain close)", () => {
  assert.equal(resolvePendingNav(null), null);
});

test("resolvePendingNav: pending with authorId → correct path and cleared intent", () => {
  const result = resolvePendingNav({ authorId: "partner-99" });
  assert.ok(result !== null);
  assert.equal(result.path, "/connect-profile/partner-99");
  assert.equal(result.cleared, null);
});

test("resolvePendingNav: uses connectProfilePath — path format is consistent", () => {
  const authorId = "user-7";
  const result = resolvePendingNav({ authorId });
  assert.ok(result !== null);
  assert.equal(result.path, connectProfilePath(authorId));
});

// ---------- close+navigate state machine — simulated component lifecycle ----------

test("viewer author tap: close intent captures active story's authorId, not a stale one", () => {
  // Simulate: user opens story A, then author-taps → onClose("author-alpha") is called.
  // The component stores makeCloseIntent("author-alpha") in pendingNav.
  // After InteractionManager fires, resolvePendingNav(pendingNav) yields the path.
  const storyA = mkStory({ id: "s1", authorId: "author-alpha" });
  const storyB = mkStory({ id: "s2", authorId: "author-beta" });

  // User views storyA and taps its author row
  const pending = makeCloseIntent(storyA.authorId);
  const result = resolvePendingNav(pending);

  assert.ok(result !== null);
  assert.equal(result.path, "/connect-profile/author-alpha");

  // storyB's profile is NOT reached
  assert.notEqual(result.path, connectProfilePath(storyB.authorId));
  // Intent is cleared after resolution
  assert.equal(result.cleared, null);
});

test("viewer X-button tap: intent is null → no navigation after close", () => {
  const intent = makeCloseIntent(undefined); // X button
  const result = resolvePendingNav(intent);
  assert.equal(result, null); // nothing pushed
});

test("viewer last-slide next: no authorId → no navigation after close", () => {
  const intent = makeCloseIntent(undefined); // goNext() on last slide calls onClose()
  assert.equal(resolvePendingNav(intent), null);
});

test("two sequential close intents: later one replaces earlier (no stale navigation)", () => {
  // If closeStory is called twice (e.g. via back gesture + author tap race),
  // the most recently stored intent wins.
  let pendingRef = makeCloseIntent("author-first");
  // Second call overrides (makeCloseIntent is pure; caller replaces the ref)
  pendingRef = makeCloseIntent("author-second");

  const result = resolvePendingNav(pendingRef);
  assert.ok(result !== null);
  assert.equal(result.path, "/connect-profile/author-second");
});

// ---------- full round-trip ----------

test("unseen → open viewer → mark seen → subsequent row tap → correct profile", () => {
  const story = mkStory({ id: "s1", authorId: "partner-42", seen: false });

  // Step 1: tap on the row — story is unseen, should open viewer
  assert.equal(storyTapAction(story, EMPTY_SEEN), "open-viewer");

  // Step 2: viewer opens → mark as seen
  const seenAfterView = markStoryAsSeen(EMPTY_SEEN, story.id);

  // Step 3: user closes viewer via author tap → intent queued
  const intent = makeCloseIntent(story.authorId);
  assert.deepEqual(intent, { authorId: "partner-42" });

  // Step 4: InteractionManager fires → resolve path
  const nav = resolvePendingNav(intent);
  assert.ok(nav !== null);
  assert.equal(nav.path, "/connect-profile/partner-42");
  assert.equal(nav.cleared, null);

  // Step 5: subsequent tap on the row bubble → seen, navigates to profile directly
  assert.equal(storyTapAction(story, seenAfterView), "navigate-to-profile");
  assert.equal(connectProfilePath(story.authorId), "/connect-profile/partner-42");
});
