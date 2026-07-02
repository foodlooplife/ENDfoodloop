import assert from "node:assert/strict";
import { test } from "node:test";

import type { ConnectStatItem } from "@/lib/types";
import {
  SHARE_PILLAR_LABEL,
  buildShareCardPayload,
  shareTagline,
  type ShareCardPillar,
} from "@/lib/shareStats";

const PILLARS: ShareCardPillar[] = ["recover", "move", "fuel", "mind", "score"];

// ---------------------------------------------------------------------------
// shareTagline — band boundaries
// ---------------------------------------------------------------------------

test("shareTagline: band boundaries at 50/70/85 are inclusive on the upper band", () => {
  for (const pillar of PILLARS) {
    const band0 = shareTagline(pillar, 0);
    const band1 = shareTagline(pillar, 50);
    const band2 = shareTagline(pillar, 70);
    const band3 = shareTagline(pillar, 85);

    // Just below each boundary stays in the lower band.
    assert.equal(shareTagline(pillar, 49), band0, `${pillar}: 49 must be band 0`);
    assert.equal(shareTagline(pillar, 69), band1, `${pillar}: 69 must be band 1`);
    assert.equal(shareTagline(pillar, 84), band2, `${pillar}: 84 must be band 2`);

    // Exactly on the boundary jumps to the upper band.
    assert.equal(shareTagline(pillar, 50), band1, `${pillar}: 50 must be band 1`);
    assert.equal(shareTagline(pillar, 70), band2, `${pillar}: 70 must be band 2`);
    assert.equal(shareTagline(pillar, 85), band3, `${pillar}: 85 must be band 3`);

    // Extremes stay within their bands.
    assert.equal(shareTagline(pillar, 100), band3, `${pillar}: 100 must be band 3`);
    assert.equal(shareTagline(pillar, 1), band0, `${pillar}: 1 must be band 0`);
  }
});

test("shareTagline: deterministic — same input always yields the same line", () => {
  for (const pillar of PILLARS) {
    for (const value of [0, 49, 50, 69, 70, 84, 85, 100]) {
      const first = shareTagline(pillar, value);
      for (let i = 0; i < 5; i++) {
        assert.equal(shareTagline(pillar, value), first);
      }
      assert.ok(first.length > 0, `${pillar}@${value}: tagline must be non-empty`);
    }
  }
});

test("shareTagline: exact German lines for the score variant", () => {
  assert.equal(shareTagline("score", 49), "Jeder Tag ist ein Neustart.");
  assert.equal(shareTagline("score", 50), "Nicht perfekt. Aber konsequent.");
  assert.equal(shareTagline("score", 70), "Bewusste Entscheidungen.");
  assert.equal(shareTagline("score", 85), "Kein Zufall. System.");
});

test("shareTagline: each pillar has 4 distinct band lines", () => {
  for (const pillar of PILLARS) {
    const lines = [0, 50, 70, 85].map((v) => shareTagline(pillar, v));
    assert.equal(new Set(lines).size, 4, `${pillar}: all 4 band lines must differ`);
  }
});

// ---------------------------------------------------------------------------
// buildShareCardPayload
// ---------------------------------------------------------------------------

function makeStats(n: number): ConnectStatItem[] {
  return Array.from({ length: n }, (_, i) => ({
    label: `Stat ${i}`,
    value: String(i * 10),
    icon: "activity",
  }));
}

test("buildShareCardPayload: all 5 pillar variants get the right label and tagline", () => {
  for (const pillar of PILLARS) {
    const payload = buildShareCardPayload(pillar, 72, makeStats(5));
    assert.equal(payload.pillar, pillar);
    assert.equal(payload.pillarLabel, SHARE_PILLAR_LABEL[pillar]);
    assert.equal(payload.heroValue, "72");
    assert.equal(payload.heroUnit, "/100");
    assert.equal(payload.tagline, shareTagline(pillar, 72));
  }
});

test("buildShareCardPayload: stats.slice(1,4) — hero stat dropped, max 3 kept", () => {
  const five = makeStats(5);
  const payload = buildShareCardPayload("fuel", 60, five);
  assert.equal(payload.stats.length, 3);
  assert.deepEqual(
    payload.stats.map((s) => s.label),
    ["Stat 1", "Stat 2", "Stat 3"],
  );
  // Original array is untouched.
  assert.equal(five.length, 5);
});

test("buildShareCardPayload: empty and short stats arrays are safe", () => {
  assert.deepEqual(buildShareCardPayload("mind", 55, []).stats, []);
  assert.deepEqual(buildShareCardPayload("mind", 55, makeStats(1)).stats, []);
  const two = buildShareCardPayload("mind", 55, makeStats(2)).stats;
  assert.equal(two.length, 1);
  assert.equal(two[0].label, "Stat 1");
});

test("buildShareCardPayload: hero score is rounded before banding", () => {
  // 84.6 rounds to 85 → band 3; 84.4 rounds to 84 → band 2.
  const up = buildShareCardPayload("score", 84.6, []);
  assert.equal(up.heroValue, "85");
  assert.equal(up.tagline, shareTagline("score", 85));

  const down = buildShareCardPayload("score", 84.4, []);
  assert.equal(down.heroValue, "84");
  assert.equal(down.tagline, shareTagline("score", 84));

  // 49.5 rounds to 50 → crosses the first boundary.
  const boundary = buildShareCardPayload("recover", 49.5, []);
  assert.equal(boundary.heroValue, "50");
  assert.equal(boundary.tagline, shareTagline("recover", 50));
});

test("buildShareCardPayload: deterministic — identical inputs give identical payloads", () => {
  const stats = makeStats(5);
  const a = buildShareCardPayload("move", 77.7, stats);
  const b = buildShareCardPayload("move", 77.7, stats);
  assert.deepEqual(a, b);
});
