// Unit tests for the useConnectStore hydration path.
//
// Guards the serialize/deserialize round-trip so a regression (bad JSON shape,
// Set/Array mismatch) cannot silently wipe joined clubs, event RSVPs, or any
// other social interaction after an app restart.
//
// Covered scenarios:
//   1. Full round-trip — every field survives serialize → JSON → deserialize.
//   2. Partial blob — missing fields fall back to defaults, not undefined/throw.
//   3. Corrupt JSON — deserializeInto never throws, returns defaults.
//   4. Non-object JSON values (null, array, number) — safe fallback.
//   5. Each field independently: likedPosts, savedPosts, followedUsers,
//      hiddenPosts, comments, joinedClubs, joinedEvents, userPosts.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_CLUBS,
  DEFAULT_EVENTS,
  DEFAULT_FOLLOWING,
  deserializeInto,
  makeDefaultState,
  serializeState,
} from "../hooks/useConnectStoreUtils";

// ---------- helpers ----------

function roundTrip(state: ReturnType<typeof makeDefaultState>) {
  const raw = JSON.stringify(serializeState(state));
  return deserializeInto(raw, makeDefaultState());
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

// ---------- defaults ----------

test("makeDefaultState returns correct default sets", () => {
  const d = makeDefaultState();
  assert.ok(setsEqual(d.followedUsers, new Set(DEFAULT_FOLLOWING)));
  assert.ok(setsEqual(d.joinedClubs, new Set(DEFAULT_CLUBS)));
  assert.ok(setsEqual(d.joinedEvents, new Set(DEFAULT_EVENTS)));
  assert.ok(setsEqual(d.likedPosts, new Set()));
  assert.ok(setsEqual(d.savedPosts, new Set()));
  assert.ok(setsEqual(d.hiddenPosts, new Set()));
  assert.deepEqual(d.comments, {});
  assert.deepEqual(d.userPosts, []);
});

// ---------- full round-trip ----------

test("full round-trip preserves likedPosts", () => {
  const s = makeDefaultState();
  s.likedPosts.add("post-1");
  s.likedPosts.add("post-2");
  const r = roundTrip(s);
  assert.ok(r.likedPosts.has("post-1"));
  assert.ok(r.likedPosts.has("post-2"));
  assert.equal(r.likedPosts.size, 2);
});

test("full round-trip preserves savedPosts", () => {
  const s = makeDefaultState();
  s.savedPosts.add("post-save-a");
  const r = roundTrip(s);
  assert.ok(r.savedPosts.has("post-save-a"));
});

test("full round-trip preserves followedUsers", () => {
  const s = makeDefaultState();
  s.followedUsers.add("user-new");
  const r = roundTrip(s);
  assert.ok(r.followedUsers.has("user-new"));
  // defaults still present
  for (const id of DEFAULT_FOLLOWING) assert.ok(r.followedUsers.has(id));
});

test("full round-trip preserves hiddenPosts", () => {
  const s = makeDefaultState();
  s.hiddenPosts.add("hidden-99");
  const r = roundTrip(s);
  assert.ok(r.hiddenPosts.has("hidden-99"));
});

test("full round-trip preserves joinedClubs", () => {
  const s = makeDefaultState();
  s.joinedClubs.add("club-new-one");
  const r = roundTrip(s);
  assert.ok(r.joinedClubs.has("club-new-one"));
  for (const id of DEFAULT_CLUBS) assert.ok(r.joinedClubs.has(id));
});

test("full round-trip preserves joinedEvents (RSVP survives restart)", () => {
  const s = makeDefaultState();
  s.joinedEvents.add("ev-extra");
  const r = roundTrip(s);
  assert.ok(r.joinedEvents.has("ev-extra"));
  for (const id of DEFAULT_EVENTS) assert.ok(r.joinedEvents.has(id));
});

test("full round-trip preserves comments", () => {
  const s = makeDefaultState();
  s.comments["post-x"] = [
    { id: "c1", authorName: "Anna", initial: "A", text: "Toll!", timeAgo: "1 min" },
  ];
  const r = roundTrip(s);
  assert.equal(r.comments["post-x"]?.length, 1);
  assert.equal(r.comments["post-x"]![0]!.text, "Toll!");
});

test("full round-trip preserves userPosts", () => {
  const s = makeDefaultState();
  s.userPosts = [
    {
      id: "p1",
      type: "workout",
      authorId: "me",
      authorName: "Anna",
      authorUsername: "anna",
      initial: "A",
      pillar: "recover",
      caption: "Hallo",
      stats: [],
      privacy: "achievement_only",
      likeCount: 0,
      commentCount: 0,
      saveCount: 0,
      timeAgo: "jetzt",
      createdAt: Date.now(),
    },
  ];
  const r = roundTrip(s);
  assert.equal(r.userPosts.length, 1);
  assert.equal(r.userPosts[0]!.id, "p1");
});

test("toggleClub off: removed club does not survive round-trip", () => {
  const s = makeDefaultState();
  // simulate un-joining the first default club
  s.joinedClubs.delete(DEFAULT_CLUBS[0]!);
  const r = roundTrip(s);
  assert.ok(!r.joinedClubs.has(DEFAULT_CLUBS[0]!), "un-joined club must not re-appear");
});

test("toggleEvent off: un-RSVPd event does not survive round-trip", () => {
  const s = makeDefaultState();
  s.joinedEvents.delete(DEFAULT_EVENTS[0]!);
  const r = roundTrip(s);
  assert.ok(!r.joinedEvents.has(DEFAULT_EVENTS[0]!), "un-RSVPd event must not re-appear");
});

// ---------- partial blob — missing fields fall back to defaults ----------

test("partial blob: missing likedPosts falls back to empty set", () => {
  const blob = JSON.stringify({ joinedClubs: ["club-a"] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.likedPosts instanceof Set);
  assert.equal(r.likedPosts.size, 0);
});

test("partial blob: missing joinedClubs falls back to defaults", () => {
  const blob = JSON.stringify({ likedPosts: ["post-1"] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.joinedClubs instanceof Set);
  for (const id of DEFAULT_CLUBS) assert.ok(r.joinedClubs.has(id));
});

test("partial blob: missing joinedEvents falls back to defaults", () => {
  const blob = JSON.stringify({ likedPosts: [] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.joinedEvents instanceof Set);
  for (const id of DEFAULT_EVENTS) assert.ok(r.joinedEvents.has(id));
});

test("partial blob: missing followedUsers falls back to defaults", () => {
  const blob = JSON.stringify({});
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.followedUsers instanceof Set);
  for (const id of DEFAULT_FOLLOWING) assert.ok(r.followedUsers.has(id));
});

test("partial blob: missing comments falls back to empty object", () => {
  const blob = JSON.stringify({ likedPosts: [] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.deepEqual(r.comments, {});
});

test("partial blob: missing userPosts falls back to empty array", () => {
  const blob = JSON.stringify({ likedPosts: [] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.deepEqual(r.userPosts, []);
});

// ---------- corrupt / invalid JSON — must not throw ----------

test("corrupt JSON: completely invalid string does not throw, returns defaults", () => {
  assert.doesNotThrow(() => {
    const r = deserializeInto("not json at all {{{", makeDefaultState());
    for (const id of DEFAULT_CLUBS) assert.ok(r.joinedClubs.has(id));
    for (const id of DEFAULT_EVENTS) assert.ok(r.joinedEvents.has(id));
  });
});

test("corrupt JSON: truncated string does not throw", () => {
  assert.doesNotThrow(() => {
    deserializeInto('{"likedPosts": ["p1"', makeDefaultState());
  });
});

test("non-object JSON: null falls back to defaults", () => {
  const r = deserializeInto("null", makeDefaultState());
  for (const id of DEFAULT_CLUBS) assert.ok(r.joinedClubs.has(id));
});

test("non-object JSON: array falls back to defaults", () => {
  const r = deserializeInto('["a","b"]', makeDefaultState());
  for (const id of DEFAULT_CLUBS) assert.ok(r.joinedClubs.has(id));
});

test("non-object JSON: number falls back to defaults", () => {
  const r = deserializeInto("42", makeDefaultState());
  for (const id of DEFAULT_CLUBS) assert.ok(r.joinedClubs.has(id));
});

// ---------- type safety: non-string array entries are filtered ----------

test("non-string entries in likedPosts are filtered out", () => {
  const blob = JSON.stringify({ likedPosts: ["valid", 123, null, "also-valid"] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.likedPosts.has("valid"));
  assert.ok(r.likedPosts.has("also-valid"));
  assert.equal(r.likedPosts.size, 2);
});

test("non-string entries in joinedClubs are filtered out", () => {
  const blob = JSON.stringify({ joinedClubs: ["club-ok", 99, false] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.joinedClubs.has("club-ok"));
  assert.equal(r.joinedClubs.size, 1);
});

test("non-string entries in joinedEvents are filtered out", () => {
  const blob = JSON.stringify({ joinedEvents: [null, "ev-ok"] });
  const r = deserializeInto(blob, makeDefaultState());
  assert.ok(r.joinedEvents.has("ev-ok"));
  assert.equal(r.joinedEvents.size, 1);
});

// ---------- serializeState produces plain arrays (JSON-safe) ----------

test("serializeState converts Sets to plain arrays", () => {
  const s = makeDefaultState();
  s.likedPosts.add("x");
  s.joinedClubs.add("club-extra");
  const p = serializeState(s);
  assert.ok(Array.isArray(p.likedPosts));
  assert.ok(Array.isArray(p.joinedClubs));
  assert.ok(Array.isArray(p.joinedEvents));
  assert.ok(Array.isArray(p.followedUsers));
  assert.ok(Array.isArray(p.hiddenPosts));
  assert.ok(Array.isArray(p.savedPosts));
  assert.ok(Array.isArray(p.userPosts));
  assert.ok(p.likedPosts.includes("x"));
  assert.ok(p.joinedClubs.includes("club-extra"));
});
