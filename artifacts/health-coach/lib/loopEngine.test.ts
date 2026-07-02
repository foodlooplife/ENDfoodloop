import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSupplementAliasIndex,
  computeLoopStreak,
  computeActiveLoops,
  resolveCurrentSupplementName,
} from "./loopEngine.js";
import type { CustomSupplement, FuelIntake, PillarLoopSuggestion } from "./types.js";

function intake(date: string, label: string): FuelIntake {
  return { id: `${date}-${label}`, date, kind: "supplement", label, amount: 1, at: 0 };
}

function suggestion(label: string, pillar: "fuel" | "move" | "recover" | "mind"): PillarLoopSuggestion {
  return {
    id: `loop-${label}`,
    source: "shop",
    refId: label,
    label,
    pillar,
    trackingType: "supplement",
    dateISO: "2025-07-01",
    activatedAt: Date.now(),
  };
}

describe("computeLoopStreak", () => {
  it("returns 0 if today not logged", () => {
    const intakes = [intake("2025-07-01", "Magnesium")];
    assert.equal(computeLoopStreak("Magnesium", "2025-07-02", intakes), 0);
  });

  it("returns 1 for today only", () => {
    const intakes = [intake("2025-07-02", "Magnesium")];
    assert.equal(computeLoopStreak("Magnesium", "2025-07-02", intakes), 1);
  });

  it("returns 2 for two consecutive days", () => {
    const intakes = [intake("2025-07-01", "Magnesium"), intake("2025-07-02", "Magnesium")];
    assert.equal(computeLoopStreak("Magnesium", "2025-07-02", intakes), 2);
  });

  it("returns 3 for three consecutive days", () => {
    const intakes = [
      intake("2025-06-30", "Magnesium"),
      intake("2025-07-01", "Magnesium"),
      intake("2025-07-02", "Magnesium"),
    ];
    assert.equal(computeLoopStreak("Magnesium", "2025-07-02", intakes), 3);
  });

  it("stops at gap — only counts from today backwards", () => {
    const intakes = [
      intake("2025-06-28", "Magnesium"), // gap at 06-29
      intake("2025-07-01", "Magnesium"),
      intake("2025-07-02", "Magnesium"),
    ];
    assert.equal(computeLoopStreak("Magnesium", "2025-07-02", intakes), 2);
  });

  it("is case-insensitive and uses 6-char prefix", () => {
    const intakes = [
      intake("2025-07-01", "MAGNES Extra"),
      intake("2025-07-02", "Magnes Ultra"),
    ];
    assert.equal(computeLoopStreak("magnes glycinate", "2025-07-02", intakes), 2);
  });

  it("handles month boundary correctly (timezone-safe)", () => {
    const intakes = [
      intake("2025-06-30", "Omega3"),
      intake("2025-07-01", "Omega3"),
    ];
    assert.equal(computeLoopStreak("Omega3", "2025-07-01", intakes), 2);
  });

  it("handles year boundary correctly", () => {
    const intakes = [
      intake("2024-12-31", "VitD"),
      intake("2025-01-01", "VitD"),
    ];
    assert.equal(computeLoopStreak("VitD", "2025-01-01", intakes), 2);
  });
});

describe("computeActiveLoops", () => {
  it("returns empty for no activated suggestions", () => {
    const s: PillarLoopSuggestion = { ...suggestion("Magnesium", "fuel"), activatedAt: undefined };
    const intakes = [intake("2025-07-01", "Magnesium"), intake("2025-07-02", "Magnesium")];
    const result = computeActiveLoops([s], intakes, "2025-07-02");
    assert.equal(result.length, 0);
  });

  it("returns empty for streak < 2", () => {
    const s = suggestion("Magnesium", "fuel");
    const intakes = [intake("2025-07-02", "Magnesium")];
    const result = computeActiveLoops([s], intakes, "2025-07-02");
    assert.equal(result.length, 0);
  });

  it("returns active loop for streak >= 2", () => {
    const s = suggestion("Magnesium", "fuel");
    const intakes = [intake("2025-07-01", "Magnesium"), intake("2025-07-02", "Magnesium")];
    const result = computeActiveLoops([s], intakes, "2025-07-02");
    assert.equal(result.length, 1);
    assert.equal(result[0]!.streak, 2);
  });

  it("ignores session-type suggestions", () => {
    const s: PillarLoopSuggestion = { ...suggestion("Yoga", "mind"), trackingType: "session" };
    const intakes: FuelIntake[] = [];
    const result = computeActiveLoops([s], intakes, "2025-07-02");
    assert.equal(result.length, 0);
  });
});

// ============================================================
// Rename survival — past intakes keep the OLD label (history stays
// honest), today's intake carries the NEW name. The alias index from
// CustomSupplement.aliases must bridge the two so streaks never break.
// ============================================================

function supp(name: string, aliases?: string[]): Pick<CustomSupplement, "name" | "aliases"> {
  return { name, aliases };
}

describe("buildSupplementAliasIndex", () => {
  it("is empty when no supplement has rename history", () => {
    const index = buildSupplementAliasIndex([supp("Magnesium"), supp("Omega-3", [])]);
    assert.equal(index.size, 0);
  });

  it("maps every variant (lowercased) to the full group", () => {
    const index = buildSupplementAliasIndex([supp("Fischöl Premium", ["Omega-3"])]);
    assert.deepEqual(index.get("fischöl premium"), ["fischöl premium", "omega-3"]);
    assert.deepEqual(index.get("omega-3"), ["fischöl premium", "omega-3"]);
  });
});

describe("computeLoopStreak with alias index (rename survival)", () => {
  // The loop tracks the shop product "Omega-3 Fischöl". The user logged it as
  // "Omega-3" for two days, then renamed the stack item to "Fischöl Premium":
  // past intakes keep "Omega-3", today's intake is "Fischöl Premium".
  const renamedIntakes = [
    intake("2025-06-30", "Omega-3"),
    intake("2025-07-01", "Omega-3"),
    intake("2025-07-02", "Fischöl Premium"),
  ];
  const aliasIndex = buildSupplementAliasIndex([supp("Fischöl Premium", ["Omega-3"])]);

  it("without the index the rename breaks the streak (the old bug)", () => {
    assert.equal(computeLoopStreak("Omega-3 Fischöl", "2025-07-02", renamedIntakes), 0);
  });

  it("with the index the streak survives the rename", () => {
    assert.equal(
      computeLoopStreak("Omega-3 Fischöl", "2025-07-02", renamedIntakes, aliasIndex),
      3,
    );
  });

  it("matches when the loop label corresponds to the NEW name and past intakes carry the old one", () => {
    assert.equal(
      computeLoopStreak("Fischöl Premium", "2025-07-02", renamedIntakes, aliasIndex),
      3,
    );
  });

  it("survives a second rename (alias chain)", () => {
    const chained = [
      intake("2025-06-30", "Omega-3"),
      intake("2025-07-01", "Fischöl Premium"),
      intake("2025-07-02", "Fischöl Ultra"),
    ];
    const index = buildSupplementAliasIndex([
      supp("Fischöl Ultra", ["Omega-3", "Fischöl Premium"]),
    ]);
    assert.equal(computeLoopStreak("Omega-3 Fischöl", "2025-07-02", chained, index), 3);
  });

  it("does not create false matches for unrelated supplements", () => {
    const index = buildSupplementAliasIndex([supp("Fischöl Premium", ["Omega-3"])]);
    const unrelated = [intake("2025-07-01", "Magnesium"), intake("2025-07-02", "Magnesium")];
    assert.equal(computeLoopStreak("Omega-3 Fischöl", "2025-07-02", unrelated, index), 0);
    assert.equal(computeLoopStreak("Magnesium", "2025-07-02", unrelated, index), 2);
  });

  it("computeActiveLoops keeps the active loop alive across a rename", () => {
    const s = suggestion("Omega-3 Fischöl", "fuel");
    const without = computeActiveLoops([s], renamedIntakes, "2025-07-02");
    assert.equal(without.length, 0, "without index the loop drops (old bug)");
    const withIndex = computeActiveLoops([s], renamedIntakes, "2025-07-02", aliasIndex);
    assert.equal(withIndex.length, 1);
    assert.equal(withIndex[0]!.streak, 3);
  });
});

// ============================================================
// Verlauf hint — old intake labels resolve to the CURRENT stack name so
// the history can show "heute: <neuer Name>" next to the honest old label.
// ============================================================

describe("resolveCurrentSupplementName", () => {
  const stack = [supp("Fischöl Premium", ["Omega-3"]), supp("Magnesium")];

  it("resolves an old alias label to the current name", () => {
    assert.equal(resolveCurrentSupplementName("Omega-3", stack), "Fischöl Premium");
  });

  it("is case-insensitive on the alias", () => {
    assert.equal(resolveCurrentSupplementName("omega-3", stack), "Fischöl Premium");
  });

  it("returns undefined when the label already IS the current name", () => {
    assert.equal(resolveCurrentSupplementName("Fischöl Premium", stack), undefined);
    assert.equal(resolveCurrentSupplementName("fischöl premium", stack), undefined);
  });

  it("returns undefined for labels with no rename history", () => {
    assert.equal(resolveCurrentSupplementName("Magnesium", stack), undefined);
    assert.equal(resolveCurrentSupplementName("Zink", stack), undefined);
  });

  it("resolves across a rename chain (any old alias → newest name)", () => {
    const chained = [supp("Fischöl Ultra", ["Omega-3", "Fischöl Premium"])];
    assert.equal(resolveCurrentSupplementName("Omega-3", chained), "Fischöl Ultra");
    assert.equal(resolveCurrentSupplementName("Fischöl Premium", chained), "Fischöl Ultra");
    assert.equal(resolveCurrentSupplementName("Fischöl Ultra", chained), undefined);
  });
});
