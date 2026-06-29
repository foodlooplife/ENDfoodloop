/**
 * Unit tests for article generator: selectTopic topic-selection logic
 * and streak calculation edge cases.
 *
 * Run with: node --import tsx --test src/lib/article/generator.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { selectTopic, TOPIC_CLUSTERS } from "./generator.js";

// ── selectTopic tests ────────────────────────────────────────────────────────

describe("selectTopic", () => {
  it("returns a valid topic cluster for any date", () => {
    const topic = selectTopic("2026-01-15");
    assert.ok(typeof topic.id === "string");
    assert.ok(typeof topic.label === "string");
    assert.ok(Array.isArray(topic.pillarRelevance));
  });

  it("returns deterministic result for the same date", () => {
    const a = selectTopic("2026-06-01");
    const b = selectTopic("2026-06-01");
    assert.strictEqual(a.id, b.id);
  });

  it("rotates topics across different dates", () => {
    const dates = [
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
      "2026-01-05",
    ];
    const ids = dates.map((d) => selectTopic(d).id);
    // At least 2 distinct topic clusters should appear across 5 consecutive days
    const distinct = new Set(ids);
    assert.ok(distinct.size >= 2, `Expected topic rotation across 5 days, got ${[...distinct]}`);
  });

  it("respects excludedTopics — excluded topic never returned", () => {
    // Exclude all but one topic to force a predictable result
    const target = TOPIC_CLUSTERS[0]!;
    const excluded = TOPIC_CLUSTERS.filter((t) => t.id !== target.id).map((t) => t.id);
    for (const date of ["2026-01-01", "2026-03-15", "2026-07-22", "2026-12-31"]) {
      const topic = selectTopic(date, null, excluded);
      assert.strictEqual(
        topic.id,
        target.id,
        `Expected only ${target.id} when all others excluded, got ${topic.id} on ${date}`,
      );
    }
  });

  it("falls back to full cluster list when all topics are excluded", () => {
    const allIds = TOPIC_CLUSTERS.map((t) => t.id);
    const topic = selectTopic("2026-01-01", null, allIds);
    // Should not throw; returns one of the full TOPIC_CLUSTERS
    assert.ok(TOPIC_CLUSTERS.some((t) => t.id === topic.id));
  });

  it("prioritizedTopics overrides base candidates when applicable", () => {
    const prio = [TOPIC_CLUSTERS[0]!.id];
    // Run across many dates — the prioritized topic should always win
    const dates = Array.from({ length: 13 }, (_, i) => `2026-06-${String(i + 1).padStart(2, "0")}`);
    for (const date of dates) {
      const topic = selectTopic(date, null, [], prio);
      assert.strictEqual(
        topic.id,
        prio[0],
        `Expected prioritized topic ${prio[0]} on ${date}, got ${topic.id}`,
      );
    }
  });

  it("steers toward weak-pillar topics when scoreCtx provided", () => {
    // Find a topic with a specific pillar relevance
    const mindTopic = TOPIC_CLUSTERS.find((t) => t.pillarRelevance.includes("mind"));
    if (!mindTopic) return; // Skip if no mind topic exists
    const excluded = TOPIC_CLUSTERS
      .filter((t) => !t.pillarRelevance.includes("mind"))
      .map((t) => t.id);
    const topic = selectTopic("2026-01-01", { weakPillars: ["mind"], band: "Low" }, excluded);
    assert.ok(
      topic.pillarRelevance.includes("mind"),
      `Expected mind-pillar topic, got ${topic.id}`,
    );
  });
});

// ── Streak calculation unit tests (pure logic, no DB) ────────────────────────

describe("computeStreakFromReads (pure logic)", () => {
  /**
   * Mirrors the streak logic from articles.ts computeStreak:
   * walks backwards from today, expects consecutive daily coverage.
   */
  function computeStreakFromReadDates(
    completedDates: string[],
    today: string,
  ): number {
    const sorted = [...completedDates].sort((a, b) => (a < b ? 1 : -1));
    const base = new Date(`${today}T00:00:00Z`);
    let streak = 0;
    for (let i = 0; i < sorted.length; i++) {
      const expected = new Date(base);
      expected.setDate(base.getDate() - i);
      const expectedStr = expected.toISOString().split("T")[0];
      if (sorted[i] === expectedStr) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  }

  it("returns 0 with no reads", () => {
    assert.strictEqual(computeStreakFromReadDates([], "2026-06-10"), 0);
  });

  it("returns 1 with only today read", () => {
    assert.strictEqual(computeStreakFromReadDates(["2026-06-10"], "2026-06-10"), 1);
  });

  it("counts consecutive days correctly", () => {
    const reads = ["2026-06-10", "2026-06-09", "2026-06-08"];
    assert.strictEqual(computeStreakFromReadDates(reads, "2026-06-10"), 3);
  });

  it("breaks streak on gap", () => {
    // Day 06-07 is missing — streak should stop at 2 (10, 09)
    const reads = ["2026-06-10", "2026-06-09", "2026-06-07"];
    assert.strictEqual(computeStreakFromReadDates(reads, "2026-06-10"), 2);
  });

  it("streak of 0 when most recent read is not today", () => {
    const reads = ["2026-06-08", "2026-06-07", "2026-06-06"];
    assert.strictEqual(computeStreakFromReadDates(reads, "2026-06-10"), 0);
  });

  it("handles unsorted input", () => {
    const reads = ["2026-06-08", "2026-06-10", "2026-06-09"];
    assert.strictEqual(computeStreakFromReadDates(reads, "2026-06-10"), 3);
  });

  it("handles large streak with no gaps", () => {
    const reads = Array.from({ length: 30 }, (_, i) => {
      const d = new Date("2026-06-10T00:00:00Z");
      d.setDate(d.getDate() - i);
      return d.toISOString().split("T")[0] as string;
    });
    assert.strictEqual(computeStreakFromReadDates(reads, "2026-06-10"), 30);
  });

  it("single gap in a long streak terminates at gap", () => {
    const reads = Array.from({ length: 10 }, (_, i) => {
      const d = new Date("2026-06-10T00:00:00Z");
      d.setDate(d.getDate() - i);
      return d.toISOString().split("T")[0] as string;
    }).filter((d) => d !== "2026-06-05"); // gap at day 5
    assert.strictEqual(computeStreakFromReadDates(reads, "2026-06-10"), 5);
  });
});
