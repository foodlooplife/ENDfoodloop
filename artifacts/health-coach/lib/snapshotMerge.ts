/**
 * snapshotMerge — per-entity conflict merge for cloud sync.
 *
 * Problem: whole-snapshot last-writer-wins can silently drop independent edits.
 * Example: Device A adds a workout while offline; Device B adds a meal.
 * When they reconnect, whichever device uploads second would overwrite the other's
 * record under pure LWW.
 *
 * Solution: client-side merge before re-upload on conflict.
 * Strategy per field category:
 *
 *   id-keyed arrays  → union by id; local device's version wins same-id conflicts.
 *                      Handles workoutSessions, foodLogs, weightLogs, bookings, etc.
 *
 *   string-set arrays → union (dedup). Handles joinedChallenges, likedPosts, etc.
 *
 *   object maps      → key-wise union; local wins for same key.
 *                      Handles postReactions, productDismissals, coachMemory, etc.
 *
 *   scalar fields    → value from the snapshot with the higher clientUpdatedAt.
 *                      Handles onboarded, demoMode, coachRole, selectedTier, etc.
 *
 * After merge the caller sets `_localUpdatedAt = Date.now()` and re-uploads so
 * the merged result becomes the new canonical version on the server.
 */

export type Snapshot = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Field catalogue
// ---------------------------------------------------------------------------

/**
 * Arrays whose elements carry an `id` string property.
 * The union of both snapshots is taken; local element wins same-id conflict.
 */
const ID_KEYED_ARRAY_FIELDS = new Set([
  "workoutSessions",
  "runSessions",
  "runActivities",
  "foodLogs",
  "fuelIntakes",
  "weightLogs",
  "loggedMeals",
  "mealFavorites",
  "protocolCompletions",
  "bookings",
  "sessionRatings",
  "partnerSuggestions",
  "matchFeedback",
  "rewardRedemptions",
  "purchases",
  "productUsage",
  "walletEntries",
  "eventFeedback",
  "challengeCheckins",
  "rehabEntries",
  "recoveryLogs",
  "autopilotDecisions",
  "feedPosts",
  "preventionRequests",
  // Custom/shop gut-health sources: persist() strips curated defaults before
  // writing, so this array only ever carries user-added entries — union by id
  // keeps additions from both devices.
  "gutHealthQuickSources",
  // User-built templates (Standardmahlzeiten & Workout-Vorlagen): union by id
  // so concurrent additions on two devices both survive; deletions are
  // protected by the tombstone pairs below.
  "standardMeals",
  "savedWorkoutTemplates",
]);

/**
 * Plain string arrays treated as sets — union (dedup) across both snapshots.
 */
const STRING_SET_FIELDS = new Set([
  "joinedChallenges",
  "likedPosts",
  "joinedGroups",
  "eventRSVPs",
  "buddyConnections",
  "reportedPosts",
  "completedPlan",
  "sources",
]);

/**
 * Object maps (string → anything) — key-wise union; local wins same key.
 */
const OBJECT_MAP_FIELDS = new Set([
  "postReactions",
  "productDismissals",
  "coachMemory",
  "coachDailyUsage",
]);

/**
 * Tombstone maps (id → removedAt ms). Merged key-wise taking the MAX
 * timestamp so the latest known removal from either device survives.
 * After merging, the corresponding id-keyed array is filtered: an entry is
 * dropped when a tombstone exists whose removedAt is newer than the entry's
 * added-timestamp (missing timestamp counts as 0 — the tombstone always wins).
 * This prevents deliberately removed entries from being resurrected by the
 * id-union merge, while a re-add / Undo AFTER the removal still survives.
 *
 * `addedAtKeys` lists which entry properties carry the added-timestamp, in
 * priority order (first numeric value wins). Different arrays name it
 * differently: gut sources & supplements use `addedAt`, fuel intakes use the
 * log timestamp `at`, meal favorites use `addedAt` (stamped on Undo/restore)
 * falling back to the original `createdAt`.
 */
const TOMBSTONE_FIELDS: ReadonlyArray<{
  tombstoneKey: string;
  arrayKey: string;
  addedAtKeys: readonly string[];
}> = [
  { tombstoneKey: "gutSourceTombstones", arrayKey: "gutHealthQuickSources", addedAtKeys: ["addedAt"] },
  { tombstoneKey: "supplementTombstones", arrayKey: "userSupplements", addedAtKeys: ["addedAt"] },
  { tombstoneKey: "fuelIntakeTombstones", arrayKey: "fuelIntakes", addedAtKeys: ["at"] },
  { tombstoneKey: "mealFavoriteTombstones", arrayKey: "mealFavorites", addedAtKeys: ["addedAt", "createdAt"] },
  // Standard meals & workout templates: `addedAt` is stamped on Undo/restore;
  // `createdAt` (the original save time) is the fallback so a template created
  // AFTER a removal on the other device survives without a restamp.
  { tombstoneKey: "standardMealTombstones", arrayKey: "standardMeals", addedAtKeys: ["addedAt", "createdAt"] },
  { tombstoneKey: "workoutTemplateTombstones", arrayKey: "savedWorkoutTemplates", addedAtKeys: ["addedAt", "createdAt"] },
];

const TOMBSTONE_KEY_SET = new Set(TOMBSTONE_FIELDS.map((t) => t.tombstoneKey));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isIdKeyed(arr: unknown): arr is Array<{ id: string }> {
  return Array.isArray(arr) && (arr.length === 0 || typeof (arr[0] as { id?: unknown }).id === "string");
}

function isStringArray(arr: unknown): arr is string[] {
  return Array.isArray(arr) && (arr.length === 0 || typeof arr[0] === "string");
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Merge two snapshots, preserving independent changes from both devices.
 *
 * @param local    - The local snapshot blob (from AsyncStorage).
 * @param remote   - The winning server snapshot (returned by PUT /me/sync-state).
 * @param localTs  - The local `clientUpdatedAt` (ms epoch).
 * @param remoteTs - The remote `clientUpdatedAt` (ms epoch).
 * @returns A merged snapshot. The caller must set `_localUpdatedAt = Date.now()`
 *          before uploading (this function does NOT set it to keep it pure/testable).
 */
export function mergeSnapshots(
  local: Snapshot,
  remote: Snapshot,
  localTs: number,
  remoteTs: number,
): Snapshot {
  // Scalar base: start from the snapshot with the newer overall timestamp.
  // This makes scalar fields (onboarded, demoMode, coachRole, selectedTier, …)
  // follow the winning device for values that can't be independently merged.
  // Strip internal bookkeeping fields (prefix _) from the base spread so the
  // merge output is clean — the caller stamps _localUpdatedAt freshly.
  const [winner, loser] =
    remoteTs >= localTs ? [remote, local] : [local, remote];

  const merged: Snapshot = Object.fromEntries(
    Object.entries(winner).filter(([k]) => !k.startsWith("_")),
  );

  // Collect all field names from both snapshots.
  const allKeys = new Set([...Object.keys(local), ...Object.keys(remote)]);

  for (const key of allKeys) {
    // Skip internal sync bookkeeping fields.
    if (key.startsWith("_")) continue;

    const localVal = local[key];
    const remoteVal = remote[key];

    if (TOMBSTONE_KEY_SET.has(key)) {
      // Key-wise union taking the MAX removedAt per id — the latest known
      // removal from either device always survives the merge.
      const objA = isPlainObject(localVal) ? localVal : {};
      const objB = isPlainObject(remoteVal) ? remoteVal : {};
      const out: Record<string, number> = {};
      for (const src of [objA, objB]) {
        for (const [id, ts] of Object.entries(src)) {
          if (typeof ts !== "number") continue;
          out[id] = Math.max(out[id] ?? 0, ts);
        }
      }
      merged[key] = out;
      continue;
    }

    if (ID_KEYED_ARRAY_FIELDS.has(key)) {
      // Union by id; local wins on same-id conflict.
      const byId = new Map<string, { id: string }>();
      if (isIdKeyed(remoteVal)) for (const item of remoteVal) byId.set(item.id, item);
      // Local overwrites same id (most recent local edit wins).
      if (isIdKeyed(localVal)) for (const item of localVal) byId.set(item.id, item);
      merged[key] = Array.from(byId.values());
      continue;
    }

    if (STRING_SET_FIELDS.has(key)) {
      // Union deduped.
      const setA = isStringArray(localVal) ? localVal : [];
      const setB = isStringArray(remoteVal) ? remoteVal : [];
      merged[key] = Array.from(new Set([...setA, ...setB]));
      continue;
    }

    if (OBJECT_MAP_FIELDS.has(key)) {
      // Key-wise union; local wins same key.
      const objA = isPlainObject(localVal) ? localVal : {};
      const objB = isPlainObject(remoteVal) ? remoteVal : {};
      merged[key] = { ...objB, ...objA }; // local (A) overwrites remote (B) same-key
      continue;
    }

    // Scalar field: winner's value is already in `merged` from the spread above.
    // Nothing to do.
  }

  // Tombstone pass: drop id-union-resurrected entries that were deliberately
  // removed on one device. An entry survives only if it was (re-)added AFTER
  // the removal (added-timestamp > removedAt); entries without one count as 0.
  for (const { tombstoneKey, arrayKey, addedAtKeys } of TOMBSTONE_FIELDS) {
    const tombstones = merged[tombstoneKey];
    const arr = merged[arrayKey];
    if (!isPlainObject(tombstones) || !isIdKeyed(arr)) continue;
    merged[arrayKey] = arr.filter((item) => {
      const removedAt = tombstones[item.id];
      if (typeof removedAt !== "number") return true;
      for (const key of addedAtKeys) {
        const addedAt = (item as Record<string, unknown>)[key];
        if (typeof addedAt === "number") return addedAt > removedAt;
      }
      return false;
    });
  }

  return merged;
}
