import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deriveModelVersionChange, type VersionRow } from "./modelVersionChange.js";

/**
 * Tests for the pure "what changed" derivation (Kap. 12.1). Rows are ordered
 * newest-first, mirroring the DESC query in computeModelVersionChange.
 */

const V1 = {
  connectorVersion: "connector@1.0.0",
  qualityModelVersion: "quality@1.0.0",
  featureVersion: "features@1.0.0",
  scoreModelVersion: "score-engine@1.0.0",
  recommendationPolicyVersion: "recommendation-policy@1.0.0",
  coachPromptVersion: "coach-prompt@1.0.0",
};

function row(date: string, versions: Partial<VersionRow> = {}): VersionRow {
  return {
    date,
    connectorVersion: null,
    qualityModelVersion: null,
    featureVersion: null,
    scoreModelVersion: null,
    recommendationPolicyVersion: null,
    coachPromptVersion: null,
    ...versions,
  };
}

describe("deriveModelVersionChange", () => {
  it("reports no change when there are no score rows", () => {
    assert.deepEqual(deriveModelVersionChange([]), {
      changed: false,
      effectiveDate: null,
      changedStages: [],
    });
  });

  it("reports no change when every row shares the same version set", () => {
    const rows = [
      row("2026-07-03", V1),
      row("2026-07-02", V1),
      row("2026-07-01", V1),
    ];
    const res = deriveModelVersionChange(rows);
    assert.equal(res.changed, false);
    assert.deepEqual(res.changedStages, []);
  });

  it("detects a single-stage bump and names only that stage", () => {
    const rows = [
      row("2026-07-03", { ...V1, scoreModelVersion: "score-engine@2.0.0" }),
      row("2026-07-02", V1),
      row("2026-07-01", V1),
    ];
    const res = deriveModelVersionChange(rows);
    assert.equal(res.changed, true);
    assert.deepEqual(res.changedStages, ["scoreModelVersion"]);
    assert.equal(res.effectiveDate, "2026-07-03");
  });

  it("uses the earliest contiguous date the current version set took effect", () => {
    const rows = [
      row("2026-07-05", { ...V1, scoreModelVersion: "score-engine@2.0.0" }),
      row("2026-07-04", { ...V1, scoreModelVersion: "score-engine@2.0.0" }),
      row("2026-07-03", { ...V1, scoreModelVersion: "score-engine@2.0.0" }),
      row("2026-07-02", V1),
      row("2026-07-01", V1),
    ];
    const res = deriveModelVersionChange(rows);
    assert.equal(res.changed, true);
    assert.equal(res.effectiveDate, "2026-07-03");
  });

  it("reports multiple changed stages when several bump together", () => {
    const rows = [
      row("2026-07-03", {
        ...V1,
        scoreModelVersion: "score-engine@2.0.0",
        recommendationPolicyVersion: "recommendation-policy@2.0.0",
      }),
      row("2026-07-02", V1),
    ];
    const res = deriveModelVersionChange(rows);
    assert.equal(res.changed, true);
    assert.deepEqual(res.changedStages.sort(), [
      "recommendationPolicyVersion",
      "scoreModelVersion",
    ]);
  });

  it("ignores pre-migration rows with no stamped versions", () => {
    const rows = [
      row("2026-07-03", V1),
      row("2026-07-02"), // all-null: unknown, must not count as a change
      row("2026-07-01"),
    ];
    const res = deriveModelVersionChange(rows);
    assert.equal(res.changed, false);
    assert.deepEqual(res.changedStages, []);
  });

  it("does not compare against pre-migration rows when only one stamped set exists", () => {
    const rows = [
      row("2026-07-03", V1),
      row("2026-07-02", V1),
      row("2026-07-01"), // null baseline below a single stamped version set
    ];
    const res = deriveModelVersionChange(rows);
    assert.equal(res.changed, false);
  });
});
