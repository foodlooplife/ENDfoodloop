/**
 * Kap. 12.1 — pure "what changed" derivation for the model/policy version note.
 *
 * This module holds ONLY the version-diff logic (no DB, no side effects) so it
 * can be unit-tested directly. The DB read lives in `score.ts`, which passes the
 * fetched rows here. It never recomputes the score — it just reads the version
 * fields already stamped on the stored score rows.
 */

// The six version fields stamped on every score row, in a stable order. Machine
// keys here match the API enum (ScoreModelChangeChangedStagesItem).
export const VERSION_FIELDS = [
  "connectorVersion",
  "qualityModelVersion",
  "featureVersion",
  "scoreModelVersion",
  "recommendationPolicyVersion",
  "coachPromptVersion",
] as const;

export type VersionField = (typeof VERSION_FIELDS)[number];
export type VersionRow = { date: string } & Record<VersionField, string | null>;

export interface ModelVersionChange {
  changed: boolean;
  effectiveDate: string | null;
  changedStages: VersionField[];
}

function versionSignature(row: VersionRow): string {
  return VERSION_FIELDS.map((f) => row[f] ?? "").join("|");
}

/**
 * Given the user's score rows ordered by date DESCENDING (newest first),
 * determine whether the most recent score carries a different model/policy
 * version set than the previous distinct one, and if so, which stages changed
 * and when the current set first took effect.
 *
 * Rows written before the versioning migration (all fields null) are treated as
 * "unknown" and skipped, so they never look like a change.
 */
export function deriveModelVersionChange(rowsDescending: VersionRow[]): ModelVersionChange {
  const stamped = rowsDescending.filter((r) => VERSION_FIELDS.some((f) => r[f] != null));
  if (stamped.length === 0) {
    return { changed: false, effectiveDate: null, changedStages: [] };
  }

  const current = stamped[0];
  const currentSig = versionSignature(current);

  // Walk back through the contiguous block sharing the current signature to
  // find both when it first took effect and the previous distinct set.
  let effectiveDate = current.date;
  let previous: VersionRow | null = null;
  for (let i = 1; i < stamped.length; i++) {
    if (versionSignature(stamped[i]) === currentSig) {
      effectiveDate = stamped[i].date;
      continue;
    }
    previous = stamped[i];
    break;
  }

  if (!previous) {
    return { changed: false, effectiveDate: null, changedStages: [] };
  }

  const changedStages = VERSION_FIELDS.filter(
    (f) => (current[f] ?? "") !== (previous![f] ?? ""),
  );

  return {
    changed: changedStages.length > 0,
    effectiveDate,
    changedStages,
  };
}
