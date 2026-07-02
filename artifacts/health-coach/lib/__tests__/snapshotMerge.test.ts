/**
 * Tests for the per-entity snapshot merge logic.
 * Run via: node --import tsx --test lib/__tests__/snapshotMerge.test.ts
 *
 * Critical scenarios:
 * 1. Independent additions on two devices both survive (no silent data loss).
 * 2. Same-id conflict: local device wins (most recent local edit).
 * 3. String-set fields are unioned (no duplicates).
 * 4. Object-map fields are merged key-wise; local wins same key.
 * 5. Scalar fields follow the snapshot with the higher overall clientUpdatedAt.
 * 6. Fields absent in one snapshot are taken from the other.
 * 7. _localUpdatedAt is never included in the merge output (caller stamps it).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mergeSnapshots } from "../snapshotMerge";
import type { Snapshot } from "../snapshotMerge";

const T1 = 1_000_000; // older (local in most tests)
const T2 = 2_000_000; // newer (remote in most tests — remote wins scalars)

// ---------------------------------------------------------------------------
// Concurrent independent additions — the core no-data-loss requirement
// ---------------------------------------------------------------------------

describe("concurrent independent additions", () => {
  it("preserves workout from device A and meal from device B", () => {
    const local: Snapshot = {
      workoutSessions: [{ id: "w1", type: "run", date: "2025-01-10" }],
      foodLogs: [],
      onboarded: true,
    };
    const remote: Snapshot = {
      workoutSessions: [],
      foodLogs: [{ id: "f1", name: "Oatmeal", kcal: 300 }],
      onboarded: true,
    };

    const merged = mergeSnapshots(local, remote, T1, T2);

    const ws = merged.workoutSessions as Array<{ id: string }>;
    const fl = merged.foodLogs as Array<{ id: string }>;
    assert.ok(ws.some((s) => s.id === "w1"), "device-A workout must survive");
    assert.ok(fl.some((f) => f.id === "f1"), "device-B meal must survive");
    assert.equal(merged.onboarded, true);
  });

  it("unions weight logs from two devices", () => {
    const local: Snapshot  = { weightLogs: [{ id: "wl1", kg: 72, date: "2025-01-10" }] };
    const remote: Snapshot = { weightLogs: [{ id: "wl2", kg: 71.5, date: "2025-01-11" }] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.weightLogs as Array<{ id: string }>).map((w) => w.id);
    assert.ok(ids.includes("wl1"), "local weight log must survive");
    assert.ok(ids.includes("wl2"), "remote weight log must survive");
    assert.equal(ids.length, 2);
  });

  it("unions bookings from two devices", () => {
    const local: Snapshot  = { bookings: [{ id: "b1", partnerId: "p1" }] };
    const remote: Snapshot = { bookings: [{ id: "b2", partnerId: "p2" }] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.bookings as Array<{ id: string }>).map((b) => b.id);
    assert.ok(ids.includes("b1") && ids.includes("b2"));
  });

  it("unions custom gut-health quick sources from two devices (shop entries survive)", () => {
    // persist() strips curated defaults before writing, so these arrays only
    // ever carry custom/shop entries — union by id must keep both.
    const local: Snapshot = {
      gutHealthQuickSources: [
        { id: "shop-p1", name: "Inulin Pulver", category: "prebiotic", isCustom: true },
      ],
    };
    const remote: Snapshot = {
      gutHealthQuickSources: [
        { id: "custom-123", name: "Hafer-Kleie", category: "fiber", isCustom: true },
      ],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.gutHealthQuickSources as Array<{ id: string }>).map((s) => s.id);
    assert.ok(ids.includes("shop-p1"), "device-A shop entry must survive");
    assert.ok(ids.includes("custom-123"), "device-B custom entry must survive");
    assert.equal(ids.length, 2);
  });

  it("unions protocolCompletions from two devices", () => {
    const local: Snapshot  = { protocolCompletions: [{ id: "pc1", pillar: "recover", date: "2025-01-10" }] };
    const remote: Snapshot = { protocolCompletions: [{ id: "pc2", pillar: "move", date: "2025-01-11" }] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.protocolCompletions as Array<{ id: string }>).map((p) => p.id);
    assert.ok(ids.includes("pc1") && ids.includes("pc2"));
    assert.equal(ids.length, 2);
  });
});

// ---------------------------------------------------------------------------
// Tombstones — removed gut sources must NOT be resurrected by the id-union
// ---------------------------------------------------------------------------

describe("gut-source removal tombstones", () => {
  it("a source removed on device A stays removed after merge with device B", () => {
    // Device A removed shop-p1 (tombstone written); device B's snapshot still
    // carries it. The id-union alone would resurrect it — the tombstone must win.
    const local: Snapshot = {
      gutHealthQuickSources: [],
      gutSourceTombstones: { "shop-p1": 5_000 },
    };
    const remote: Snapshot = {
      gutHealthQuickSources: [
        { id: "shop-p1", name: "Inulin Pulver", category: "prebiotic", isCustom: true },
      ],
      gutSourceTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.gutHealthQuickSources as Array<{ id: string }>).map((s) => s.id);
    assert.ok(!ids.includes("shop-p1"), "removed source must NOT be resurrected");
    assert.deepEqual(merged.gutSourceTombstones, { "shop-p1": 5_000 }, "tombstone survives the merge");
  });

  it("tombstone wins also when the removing device's snapshot is the remote one", () => {
    const local: Snapshot = {
      gutHealthQuickSources: [
        { id: "custom-abc", name: "Hafer-Kleie", category: "fiber", isCustom: true },
      ],
      gutSourceTombstones: {},
    };
    const remote: Snapshot = {
      gutHealthQuickSources: [],
      gutSourceTombstones: { "custom-abc": 5_000 },
    };

    const merged = mergeSnapshots(local, remote, T2, T1); // local even newer overall
    const ids = (merged.gutHealthQuickSources as Array<{ id: string }>).map((s) => s.id);
    assert.ok(!ids.includes("custom-abc"), "remote removal must suppress local copy");
  });

  it("a re-add newer than the removal survives the tombstone", () => {
    // Shop ids are deterministic: remove (t=5000) then re-add (addedAt=9000).
    const local: Snapshot = {
      gutHealthQuickSources: [
        { id: "shop-p1", name: "Inulin Pulver", category: "prebiotic", isCustom: true, addedAt: 9_000 },
      ],
      gutSourceTombstones: { "shop-p1": 5_000 },
    };
    const remote: Snapshot = {
      gutHealthQuickSources: [
        { id: "shop-p1", name: "Inulin Pulver", category: "prebiotic", isCustom: true },
      ],
      gutSourceTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T2, T1);
    const ids = (merged.gutHealthQuickSources as Array<{ id: string }>).map((s) => s.id);
    assert.ok(ids.includes("shop-p1"), "re-added source (addedAt > removedAt) must survive");
  });

  it("takes the MAX removedAt per id when both devices tombstoned", () => {
    const local: Snapshot = { gutSourceTombstones: { "shop-p1": 5_000 } };
    const remote: Snapshot = { gutSourceTombstones: { "shop-p1": 8_000, "custom-x": 3_000 } };

    const merged = mergeSnapshots(local, remote, T1, T2);
    assert.deepEqual(merged.gutSourceTombstones, { "shop-p1": 8_000, "custom-x": 3_000 });
  });

  it("sources without a tombstone still union normally", () => {
    const local: Snapshot = {
      gutHealthQuickSources: [
        { id: "custom-a", name: "A", category: "fiber", isCustom: true },
      ],
      gutSourceTombstones: { "shop-gone": 5_000 },
    };
    const remote: Snapshot = {
      gutHealthQuickSources: [
        { id: "custom-b", name: "B", category: "fermented", isCustom: true },
        { id: "shop-gone", name: "Gone", category: "prebiotic", isCustom: true },
      ],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.gutHealthQuickSources as Array<{ id: string }>).map((s) => s.id).sort();
    assert.deepEqual(ids, ["custom-a", "custom-b"], "untombstoned entries union; tombstoned one is dropped");
  });
});

// ---------------------------------------------------------------------------
// Tombstones — removed supplements / fuel intakes / meal favorites
// ---------------------------------------------------------------------------

describe("supplement removal tombstones", () => {
  it("a supplement removed on device A stays removed after merge with device B", () => {
    const local: Snapshot = {
      userSupplements: [],
      supplementTombstones: { "supp-x": 5_000 },
    };
    const remote: Snapshot = {
      userSupplements: [
        { id: "supp-x", name: "Kreatin", targetAmount: 5, unit: "g", addedAt: 1_000 },
      ],
      supplementTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.userSupplements as Array<{ id: string }>).map((s) => s.id);
    assert.ok(!ids.includes("supp-x"), "removed supplement must NOT be resurrected");
    assert.deepEqual(merged.supplementTombstones, { "supp-x": 5_000 });
  });

  it("tombstone wins for legacy supplements without addedAt", () => {
    const local: Snapshot = {
      userSupplements: [],
      supplementTombstones: { "supp-legacy": 5_000 },
    };
    const remote: Snapshot = {
      userSupplements: [
        { id: "supp-legacy", name: "Magnesium", targetAmount: 400, unit: "mg" },
      ],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.userSupplements as Array<{ id: string }>).map((s) => s.id);
    assert.ok(!ids.includes("supp-legacy"), "legacy entry without addedAt counts as 0 — tombstone wins");
  });

  it("Undo (restore with fresh addedAt) survives an older tombstone", () => {
    // Device A: remove (t=5000) then Undo → same id, fresh addedAt=9000.
    // Device B still has the old copy AND may have received the tombstone.
    const local: Snapshot = {
      userSupplements: [
        { id: "supp-x", name: "Kreatin", targetAmount: 5, unit: "g", addedAt: 9_000 },
      ],
      supplementTombstones: { "supp-x": 5_000 },
    };
    const remote: Snapshot = {
      userSupplements: [
        { id: "supp-x", name: "Kreatin", targetAmount: 5, unit: "g", addedAt: 1_000 },
      ],
      supplementTombstones: { "supp-x": 5_000 },
    };

    const merged = mergeSnapshots(local, remote, T2, T1);
    const supp = (merged.userSupplements as Array<{ id: string; addedAt?: number }>).find(
      (s) => s.id === "supp-x",
    );
    assert.ok(supp, "restored supplement (addedAt > removedAt) must survive");
    assert.equal(supp?.addedAt, 9_000, "local (restoring) copy wins the same-id conflict");
  });
});

describe("fuel-intake removal tombstones", () => {
  it("an intake removed on device A stays removed after merge with device B", () => {
    // FuelIntake carries its log timestamp `at` (always set), which the
    // tombstone pass uses as the added-timestamp.
    const local: Snapshot = {
      fuelIntakes: [],
      fuelIntakeTombstones: { i1: 5_000 },
    };
    const remote: Snapshot = {
      fuelIntakes: [
        { id: "i1", date: "2026-07-01", kind: "supplement", label: "Kreatin", amount: 1, at: 1_000 },
        { id: "i2", date: "2026-07-01", kind: "hydration", label: "Wasser", amount: 0.5, at: 2_000 },
      ],
      fuelIntakeTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.fuelIntakes as Array<{ id: string }>).map((i) => i.id);
    assert.ok(!ids.includes("i1"), "removed intake must NOT be resurrected");
    assert.ok(ids.includes("i2"), "untombstoned intake still unions normally");
  });

  it("an intake logged after the removal survives (at > removedAt)", () => {
    const local: Snapshot = {
      fuelIntakes: [
        { id: "i1", date: "2026-07-01", kind: "supplement", label: "Kreatin", amount: 1, at: 9_000 },
      ],
      fuelIntakeTombstones: { i1: 5_000 },
    };
    const remote: Snapshot = { fuelIntakes: [], fuelIntakeTombstones: {} };

    const merged = mergeSnapshots(local, remote, T2, T1);
    const ids = (merged.fuelIntakes as Array<{ id: string }>).map((i) => i.id);
    assert.ok(ids.includes("i1"), "newer intake (at > removedAt) must survive");
  });
});

describe("meal-favorite removal tombstones", () => {
  it("a favorite removed on device A stays removed after merge with device B", () => {
    const local: Snapshot = {
      mealFavorites: [],
      mealFavoriteTombstones: { "fav-1": 5_000 },
    };
    const remote: Snapshot = {
      mealFavorites: [
        { id: "fav-1", name: "Porridge", mealType: "Frühstück", foods: [], createdAt: 1_000 },
      ],
      mealFavoriteTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.mealFavorites as Array<{ id: string }>).map((f) => f.id);
    assert.ok(!ids.includes("fav-1"), "removed favorite must NOT be resurrected");
    assert.deepEqual(merged.mealFavoriteTombstones, { "fav-1": 5_000 });
  });

  it("Undo (restore with fresh addedAt) beats an older tombstone; createdAt stays original", () => {
    const local: Snapshot = {
      mealFavorites: [
        { id: "fav-1", name: "Porridge", mealType: "Frühstück", foods: [], createdAt: 1_000, addedAt: 9_000 },
      ],
      mealFavoriteTombstones: { "fav-1": 5_000 },
    };
    const remote: Snapshot = {
      mealFavorites: [
        { id: "fav-1", name: "Porridge", mealType: "Frühstück", foods: [], createdAt: 1_000 },
      ],
      mealFavoriteTombstones: { "fav-1": 5_000 },
    };

    const merged = mergeSnapshots(local, remote, T2, T1);
    const fav = (merged.mealFavorites as Array<{ id: string; createdAt: number; addedAt?: number }>).find(
      (f) => f.id === "fav-1",
    );
    assert.ok(fav, "restored favorite (addedAt > removedAt) must survive");
    assert.equal(fav?.createdAt, 1_000, "createdAt stays the original save time");
  });

  it("without addedAt the merge falls back to createdAt (older createdAt loses)", () => {
    const local: Snapshot = {
      mealFavorites: [],
      mealFavoriteTombstones: { "fav-old": 5_000 },
    };
    const remote: Snapshot = {
      mealFavorites: [
        { id: "fav-old", name: "Alt", mealType: "Snack", foods: [], createdAt: 1_000 },
        { id: "fav-new", name: "Neu", mealType: "Snack", foods: [], createdAt: 8_000 },
      ],
      mealFavoriteTombstones: { "fav-new": 5_000 },
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.mealFavorites as Array<{ id: string }>).map((f) => f.id);
    assert.ok(!ids.includes("fav-old"), "createdAt < removedAt → tombstone wins");
    assert.ok(ids.includes("fav-new"), "createdAt > removedAt → favorite saved after removal survives");
  });
});

// ---------------------------------------------------------------------------
// Tombstones — Standardmahlzeiten & workout templates
// ---------------------------------------------------------------------------

describe("standard-meal removal tombstones", () => {
  it("concurrent additions on two devices both survive (union by id)", () => {
    const local: Snapshot = {
      standardMeals: [{ id: "sm-a", name: "Frühstücks-Bowl", ingredients: [], createdAt: 3_000 }],
    };
    const remote: Snapshot = {
      standardMeals: [{ id: "sm-b", name: "Mittags-Wrap", ingredients: [], createdAt: 4_000 }],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.standardMeals as Array<{ id: string }>).map((m) => m.id).sort();
    assert.deepEqual(ids, ["sm-a", "sm-b"], "no meal may be silently dropped");
  });

  it("a meal removed on device A stays removed after merge with device B", () => {
    const local: Snapshot = {
      standardMeals: [],
      standardMealTombstones: { "sm-1": 5_000 },
    };
    const remote: Snapshot = {
      standardMeals: [{ id: "sm-1", name: "Porridge", ingredients: [], createdAt: 1_000 }],
      standardMealTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.standardMeals as Array<{ id: string }>).map((m) => m.id);
    assert.ok(!ids.includes("sm-1"), "removed meal must NOT be resurrected");
    assert.deepEqual(merged.standardMealTombstones, { "sm-1": 5_000 });
  });

  it("Undo (restore with fresh addedAt) beats an older tombstone; createdAt stays original", () => {
    const local: Snapshot = {
      standardMeals: [
        { id: "sm-1", name: "Porridge", ingredients: [], createdAt: 1_000, addedAt: 9_000 },
      ],
      standardMealTombstones: { "sm-1": 5_000 },
    };
    const remote: Snapshot = {
      standardMeals: [{ id: "sm-1", name: "Porridge", ingredients: [], createdAt: 1_000 }],
      standardMealTombstones: { "sm-1": 5_000 },
    };

    const merged = mergeSnapshots(local, remote, T2, T1);
    const meal = (merged.standardMeals as Array<{ id: string; createdAt: number }>).find(
      (m) => m.id === "sm-1",
    );
    assert.ok(meal, "restored meal (addedAt > removedAt) must survive");
    assert.equal(meal?.createdAt, 1_000, "createdAt stays the original save time");
  });

  it("without addedAt the merge falls back to createdAt (meal created after removal survives)", () => {
    const local: Snapshot = {
      standardMeals: [],
      standardMealTombstones: { "sm-old": 5_000, "sm-new": 5_000 },
    };
    const remote: Snapshot = {
      standardMeals: [
        { id: "sm-old", name: "Alt", ingredients: [], createdAt: 1_000 },
        { id: "sm-new", name: "Neu", ingredients: [], createdAt: 8_000 },
      ],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.standardMeals as Array<{ id: string }>).map((m) => m.id);
    assert.ok(!ids.includes("sm-old"), "createdAt < removedAt → tombstone wins");
    assert.ok(ids.includes("sm-new"), "createdAt > removedAt → meal saved after removal survives");
  });
});

describe("workout-template removal tombstones", () => {
  it("concurrent additions on two devices both survive (union by id)", () => {
    const local: Snapshot = {
      savedWorkoutTemplates: [{ id: "wt-a", name: "Push Day", exercises: [], createdAt: 3_000 }],
    };
    const remote: Snapshot = {
      savedWorkoutTemplates: [{ id: "wt-b", name: "Pull Day", exercises: [], createdAt: 4_000 }],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.savedWorkoutTemplates as Array<{ id: string }>).map((t) => t.id).sort();
    assert.deepEqual(ids, ["wt-a", "wt-b"], "no template may be silently dropped");
  });

  it("a template removed on device A stays removed after merge with device B", () => {
    const local: Snapshot = {
      savedWorkoutTemplates: [],
      workoutTemplateTombstones: { "wt-1": 5_000 },
    };
    const remote: Snapshot = {
      savedWorkoutTemplates: [{ id: "wt-1", name: "Leg Day", exercises: [], createdAt: 1_000 }],
      workoutTemplateTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const ids = (merged.savedWorkoutTemplates as Array<{ id: string }>).map((t) => t.id);
    assert.ok(!ids.includes("wt-1"), "removed template must NOT be resurrected");
    assert.deepEqual(merged.workoutTemplateTombstones, { "wt-1": 5_000 });
  });

  it("tombstone wins also when the removing device's snapshot is the remote one", () => {
    const local: Snapshot = {
      savedWorkoutTemplates: [{ id: "wt-1", name: "Leg Day", exercises: [], createdAt: 1_000 }],
      workoutTemplateTombstones: {},
    };
    const remote: Snapshot = {
      savedWorkoutTemplates: [],
      workoutTemplateTombstones: { "wt-1": 5_000 },
    };

    const merged = mergeSnapshots(local, remote, T2, T1); // local even newer overall
    const ids = (merged.savedWorkoutTemplates as Array<{ id: string }>).map((t) => t.id);
    assert.ok(!ids.includes("wt-1"), "remote removal must suppress local copy");
  });

  it("a template (re-)added after the removal survives via addedAt / fresh createdAt", () => {
    const local: Snapshot = {
      savedWorkoutTemplates: [
        { id: "wt-1", name: "Leg Day", exercises: [], createdAt: 1_000, addedAt: 9_000 },
        { id: "wt-2", name: "Neu", exercises: [], createdAt: 8_000 },
      ],
      workoutTemplateTombstones: { "wt-1": 5_000, "wt-2": 5_000 },
    };
    const remote: Snapshot = {
      savedWorkoutTemplates: [],
      workoutTemplateTombstones: {},
    };

    const merged = mergeSnapshots(local, remote, T2, T1);
    const ids = (merged.savedWorkoutTemplates as Array<{ id: string }>).map((t) => t.id).sort();
    assert.deepEqual(ids, ["wt-1", "wt-2"], "addedAt > removedAt and createdAt > removedAt both survive");
  });
});

// ---------------------------------------------------------------------------
// Same-id conflicts — local device wins
// ---------------------------------------------------------------------------

describe("same-id conflicts (local wins)", () => {
  it("local version of same workout id wins", () => {
    const local: Snapshot  = { workoutSessions: [{ id: "w1", rpe: 8 }] };
    const remote: Snapshot = { workoutSessions: [{ id: "w1", rpe: 6 }] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const w1 = (merged.workoutSessions as Array<{ id: string; rpe: number }>).find((s) => s.id === "w1");
    assert.equal(w1?.rpe, 8, "local edit (rpe=8) must win over remote (rpe=6)");
  });

  it("unique ids from both survive when some overlap", () => {
    const local: Snapshot = {
      foodLogs: [{ id: "f1", name: "Apple" }, { id: "f2", name: "Banana" }],
    };
    const remote: Snapshot = {
      foodLogs: [{ id: "f1", name: "Apple-remote" }, { id: "f3", name: "Cherry" }],
    };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const logs = merged.foodLogs as Array<{ id: string; name: string }>;
    assert.equal(logs.find((f) => f.id === "f1")?.name, "Apple", "f1 local name wins");
    assert.ok(logs.find((f) => f.id === "f2"), "f2 (local-only) must survive");
    assert.ok(logs.find((f) => f.id === "f3"), "f3 (remote-only) must survive");
    assert.equal(logs.length, 3);
  });
});

// ---------------------------------------------------------------------------
// String-set fields — set union
// ---------------------------------------------------------------------------

describe("string-set fields (union)", () => {
  it("unions joinedChallenges without duplicates", () => {
    const local: Snapshot  = { joinedChallenges: ["c1", "c2"] };
    const remote: Snapshot = { joinedChallenges: ["c2", "c3"] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const chs = (merged.joinedChallenges as string[]).sort();
    assert.deepEqual(chs, ["c1", "c2", "c3"]);
  });

  it("unions likedPosts", () => {
    const local: Snapshot  = { likedPosts: ["post-a"] };
    const remote: Snapshot = { likedPosts: ["post-b"] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    assert.deepEqual((merged.likedPosts as string[]).sort(), ["post-a", "post-b"]);
  });

  it("handles empty set from one side", () => {
    const local: Snapshot  = { joinedChallenges: [] };
    const remote: Snapshot = { joinedChallenges: ["c1"] };

    const merged = mergeSnapshots(local, remote, T1, T2);
    assert.deepEqual(merged.joinedChallenges, ["c1"]);
  });
});

// ---------------------------------------------------------------------------
// Object-map fields — key-wise union; local wins same key
// ---------------------------------------------------------------------------

describe("object-map fields (local wins same key)", () => {
  it("unions postReactions; local wins same key", () => {
    const local: Snapshot  = { postReactions: { post1: ["❤️"], post2: ["👍"] } };
    const remote: Snapshot = { postReactions: { post1: ["👍", "❤️"], post3: ["😊"] } };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const pr = merged.postReactions as Record<string, unknown>;
    assert.deepEqual(pr.post1, ["❤️"], "post1 local wins");
    assert.deepEqual(pr.post2, ["👍"], "post2 local-only survives");
    assert.deepEqual(pr.post3, ["😊"], "post3 remote-only survives");
  });

  it("merges productDismissals", () => {
    const local: Snapshot  = { productDismissals: { p1: 1000, p2: 2000 } };
    const remote: Snapshot = { productDismissals: { p2: 1500, p3: 3000 } };

    const merged = mergeSnapshots(local, remote, T1, T2);
    const pd = merged.productDismissals as Record<string, number>;
    assert.equal(pd.p1, 1000);
    assert.equal(pd.p2, 2000, "local wins same key");
    assert.equal(pd.p3, 3000);
  });
});

// ---------------------------------------------------------------------------
// Scalar fields — follow the newer snapshot overall
// ---------------------------------------------------------------------------

describe("scalar fields follow newer snapshot", () => {
  it("remote scalar values win when remote is newer", () => {
    const local: Snapshot  = { coachRole: "default", onboarded: false };
    const remote: Snapshot = { coachRole: "longevity", onboarded: true };

    const merged = mergeSnapshots(local, remote, T1, T2); // T2 > T1 → remote
    assert.equal(merged.coachRole, "longevity");
    assert.equal(merged.onboarded, true);
  });

  it("local scalar values win when local is newer", () => {
    const local: Snapshot  = { coachRole: "longevity", onboarded: true };
    const remote: Snapshot = { coachRole: "default", onboarded: false };

    const merged = mergeSnapshots(local, remote, T2, T1); // T2 > T1 → local
    assert.equal(merged.coachRole, "longevity");
    assert.equal(merged.onboarded, true);
  });
});

// ---------------------------------------------------------------------------
// Fields absent in one snapshot
// ---------------------------------------------------------------------------

describe("fields absent in one snapshot", () => {
  it("takes field from other snapshot when absent in winner", () => {
    const local: Snapshot  = { protocolCompletions: [{ id: "pc1", pillar: "recover", date: "2025-01-10" }] };
    const remote: Snapshot = { coachRole: "longevity" };

    const merged = mergeSnapshots(local, remote, T1, T2);
    assert.equal((merged.protocolCompletions as Array<{ id: string }>)?.[0]?.id, "pc1");
    assert.equal(merged.coachRole, "longevity");
  });

  it("does not include _localUpdatedAt in the merged output (caller stamps it)", () => {
    const local: Snapshot  = { _localUpdatedAt: T1, onboarded: true };
    const remote: Snapshot = { _localUpdatedAt: T2, onboarded: true };

    const merged = mergeSnapshots(local, remote, T1, T2);
    assert.ok(!("_localUpdatedAt" in merged), "_localUpdatedAt must not appear in merged blob");
  });
});
