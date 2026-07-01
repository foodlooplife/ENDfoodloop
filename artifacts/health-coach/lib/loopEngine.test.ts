import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeLoopStreak, computeActiveLoops } from "./loopEngine.js";
import type { FuelIntake, PillarLoopSuggestion } from "./types.js";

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
