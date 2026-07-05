// Unit / integration tests for coachStream.ts — Loopy fallback contract.
//
// Covers:
//   1. consent=off  → streamLoopyResponse resolves immediately with
//      reason:"consent" and never creates an XHR.
//   2. network error → onerror fires, resolves with reason:"network".
//   3. timeout      → ontimeout fires, resolves with reason:"network".
//   4. HTTP 403     → HEADERS_RECEIVED with 403, resolves with reason:"consent".
//   5. HTTP 503     → DONE with 503, resolves with reason:"ai".
//   6. onDelta streaming → partial readyState=3 frames accumulate text,
//      final result is ok:true with the full text.
//   7. safetyOverride frame → onSafetyOverride is called with the override text
//      and the result is ok:false (the override replaces the streamed answer).
//   8. buildLoopyNote — pure-function smoke test.
//   9. buildLoopyContextDTO — pure-function DTO shape test.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import type { ConsentBlock } from "./types.js";
import type { ScoreResult, PillarResult, ScoreDriver } from "@workspace/score-engine";
import type { TwinPattern } from "./twinPatterns.js";
import {
  streamLoopyResponse,
  buildLoopyNote,
  buildLoopyContextDTO,
} from "./coachStream.js";
import { buildImproveNowContext, generateCoachResponse } from "./coach.js";

// ── Minimal fixture helpers ───────────────────────────────────────────────────

function pillar(key: "recover" | "move" | "fuel" | "mind", score = 70): PillarResult {
  return { key, score, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.25 };
}

function mkScore(total = 72): ScoreResult {
  return {
    date: "2026-06-30",
    total,
    category: "Balanced",
    confidence: 0.8,
    pillars: {
      recover: pillar("recover", 74),
      move: pillar("move", 70),
      fuel: pillar("fuel", 68),
      mind: pillar("mind", 76),
    },
    drivers: [
      {
        direction: "positive",
        pillar: "recover",
        metricKey: "hrv",
        impact: 4.2,
        title: "Gute HRV",
        explanation: "Deine HRV liegt über der Baseline.",
        recommendedAction: "Halte die Schlafkonsistenz bei.",
      } satisfies ScoreDriver,
    ],
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    safety: {
      biologicalScoreCapped: false,
      cappedAt: null,
      recoverMovePenaltyApplied: 0,
      moveIntenseBlocked: false,
      moveCapZone: null,
      recoverPriorityBoost: false,
      notes: [],
    },
    crossPillarSignals: [],
  };
}

function consent(id: string, enabled: boolean): ConsentBlock {
  return { id, enabled, title: id, purpose: "" };
}

/** consents with block J (ai_processing) ON */
function consentsOn(): ConsentBlock[] {
  return [consent("J", true)];
}

/** consents with block J OFF */
function consentsOff(): ConsentBlock[] {
  return [consent("J", false)];
}

/** empty consents array — block J absent → falls back to default false */
function consentsEmpty(): ConsentBlock[] {
  return [];
}

const NO_PATTERNS: TwinPattern[] = [];

// ── XHR mock infrastructure ───────────────────────────────────────────────────
//
// streamCoachMessage creates `new XMLHttpRequest()` directly. In Node.js that
// class does not exist, so we inject a minimal mock onto `globalThis` before
// each test that needs it, and restore (delete) it afterwards.

type XhrCallback = (xhr: MockXHR) => void;

let xhrTrigger: XhrCallback = () => {};

class MockXHR {
  readyState = 0;
  status = 0;
  responseText = "";
  onreadystatechange: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  open(_method: string, _url: string): void {}
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  setRequestHeader(_name: string, _value: string): void {}
  send(_body: string): void {
    xhrTrigger(this);
  }
}

function installMockXHR(): void {
  (globalThis as Record<string, unknown>)["XMLHttpRequest"] = MockXHR;
}

function uninstallMockXHR(): void {
  delete (globalThis as Record<string, unknown>)["XMLHttpRequest"];
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("streamLoopyResponse — consent gate", () => {
  test("consent=off resolves immediately with reason:consent, no XHR created", async () => {
    let xhrCreated = false;
    (globalThis as Record<string, unknown>)["XMLHttpRequest"] = class {
      constructor() { xhrCreated = true; }
    };

    const deltas: string[] = [];
    const result = await streamLoopyResponse({
      question: "Wie geht es mir?",
      score: mkScore(),
      consents: consentsOff(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: (d) => deltas.push(d) },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "consent");
    assert.equal(result.text, "");
    assert.equal(deltas.length, 0, "onDelta must not fire when consent is off");
    assert.equal(xhrCreated, false, "XHR must not be instantiated when consent is off");

    uninstallMockXHR();
  });

  test("empty consents (block J absent) also resolves with reason:consent", async () => {
    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsEmpty(),
      accuracyScore: 30,
      historyDays: 10,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "consent");
  });
});

describe("streamLoopyResponse — network failures", () => {
  beforeEach(installMockXHR);
  afterEach(() => { uninstallMockXHR(); xhrTrigger = () => {}; });

  test("onerror → reason:network", async () => {
    xhrTrigger = (xhr) => {
      xhr.onerror?.();
    };

    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "network");
  });

  test("ontimeout → reason:network", async () => {
    xhrTrigger = (xhr) => {
      xhr.ontimeout?.();
    };

    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "network");
  });
});

describe("streamLoopyResponse — HTTP error codes", () => {
  beforeEach(installMockXHR);
  afterEach(() => { uninstallMockXHR(); xhrTrigger = () => {}; });

  test("HTTP 403 at HEADERS_RECEIVED → reason:consent", async () => {
    xhrTrigger = (xhr) => {
      xhr.readyState = 2; // HEADERS_RECEIVED
      xhr.status = 403;
      xhr.onreadystatechange?.();
    };

    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "consent");
  });

  test("HTTP 403 at DONE → reason:consent", async () => {
    xhrTrigger = (xhr) => {
      xhr.readyState = 4; // DONE
      xhr.status = 403;
      xhr.onreadystatechange?.();
    };

    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "consent");
  });

  test("HTTP 503 at DONE → reason:ai", async () => {
    xhrTrigger = (xhr) => {
      xhr.readyState = 4;
      xhr.status = 503;
      xhr.onreadystatechange?.();
    };

    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "ai");
  });

  test("HTTP 401 at HEADERS_RECEIVED → reason:unauthorized", async () => {
    xhrTrigger = (xhr) => {
      xhr.readyState = 2;
      xhr.status = 401;
      xhr.onreadystatechange?.();
    };

    const result = await streamLoopyResponse({
      question: "Test",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "unauthorized");
  });
});

describe("streamLoopyResponse — SSE streaming (onDelta)", () => {
  beforeEach(installMockXHR);
  afterEach(() => { uninstallMockXHR(); xhrTrigger = () => {}; });

  test("onDelta fires for each content frame, result is ok:true", async () => {
    const frames = [
      { content: "Hallo " },
      { content: "Welt!" },
      { done: true },
    ];
    const sseText = frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join("");

    xhrTrigger = (xhr) => {
      // Simulate streaming: readyState=3 then readyState=4
      xhr.readyState = 3;
      xhr.responseText = sseText;
      xhr.onreadystatechange?.();
      xhr.readyState = 4;
      xhr.status = 200;
      xhr.onreadystatechange?.();
    };

    const deltas: string[] = [];
    const result = await streamLoopyResponse({
      question: "Wie läuft es?",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: (d) => deltas.push(d) },
    });

    assert.ok(result.ok, "result.ok should be true after a successful stream");
    assert.equal(result.text, "Hallo Welt!");
    assert.deepEqual(deltas, ["Hallo ", "Welt!"], "onDelta called once per content frame");
  });

  test("incremental readyState=3 chunks accumulate text correctly", async () => {
    // Simulate two separate readyState=3 ticks with partial frames
    const frame1 = `data: ${JSON.stringify({ content: "Teil 1 " })}\n\n`;
    const frame2 = `data: ${JSON.stringify({ content: "Teil 2" })}\n\ndata: ${JSON.stringify({ done: true })}\n\n`;

    xhrTrigger = (xhr) => {
      xhr.readyState = 3;
      xhr.responseText = frame1;
      xhr.onreadystatechange?.();
      // Second tick: append more text
      xhr.responseText = frame1 + frame2;
      xhr.onreadystatechange?.();
      xhr.readyState = 4;
      xhr.status = 200;
      xhr.onreadystatechange?.();
    };

    const deltas: string[] = [];
    const result = await streamLoopyResponse({
      question: "Inkrementell?",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 60,
      historyDays: 45,
      patterns: NO_PATTERNS,
      handlers: { onDelta: (d) => deltas.push(d) },
    });

    assert.ok(result.ok);
    assert.equal(result.text, "Teil 1 Teil 2");
    assert.deepEqual(deltas, ["Teil 1 ", "Teil 2"]);
  });

  test("malformed SSE frame is silently skipped, valid frames still fire", async () => {
    const sseText =
      "data: NOT_JSON\n\n" +
      `data: ${JSON.stringify({ content: "OK" })}\n\n` +
      `data: ${JSON.stringify({ done: true })}\n\n`;

    xhrTrigger = (xhr) => {
      xhr.readyState = 3;
      xhr.responseText = sseText;
      xhr.onreadystatechange?.();
      xhr.readyState = 4;
      xhr.status = 200;
      xhr.onreadystatechange?.();
    };

    const deltas: string[] = [];
    const result = await streamLoopyResponse({
      question: "Robustness?",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: (d) => deltas.push(d) },
    });

    assert.ok(result.ok);
    assert.deepEqual(deltas, ["OK"]);
  });
});

describe("streamLoopyResponse — safety override frame", () => {
  beforeEach(installMockXHR);
  afterEach(() => { uninstallMockXHR(); xhrTrigger = () => {}; });

  test("safetyOverride frame calls onSafetyOverride and result.text = override text", async () => {
    const override = "Bitte wende dich an einen Arzt.";
    const sseText =
      `data: ${JSON.stringify({ content: "Streamed answer " })}\n\n` +
      `data: ${JSON.stringify({ safetyOverride: override })}\n\n`;

    xhrTrigger = (xhr) => {
      xhr.readyState = 3;
      xhr.responseText = sseText;
      xhr.onreadystatechange?.();
      xhr.readyState = 4;
      xhr.status = 200;
      xhr.onreadystatechange?.();
    };

    const overrides: string[] = [];
    const result = await streamLoopyResponse({
      question: "Ich habe Herzschmerzen.",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: {
        onDelta: () => {},
        onSafetyOverride: (t) => overrides.push(t),
      },
    });

    assert.equal(overrides.length, 1);
    assert.equal(overrides[0], override);
    // When a safety override fires the result is not ok (the override replaces answer)
    assert.equal(result.ok, false);
    assert.equal(result.text, override);
  });

  test("safetyOverride without onSafetyOverride handler does not throw", async () => {
    const override = "Sicherheitshinweis.";
    const sseText = `data: ${JSON.stringify({ safetyOverride: override })}\n\n`;

    xhrTrigger = (xhr) => {
      xhr.readyState = 4;
      xhr.responseText = sseText;
      xhr.status = 200;
      xhr.onreadystatechange?.();
    };

    await assert.doesNotReject(
      streamLoopyResponse({
        question: "Test",
        score: mkScore(),
        consents: consentsOn(),
        accuracyScore: 50,
        historyDays: 30,
        patterns: NO_PATTERNS,
        handlers: { onDelta: () => {} }, // no onSafetyOverride provided
      }),
    );
  });
});

describe("streamLoopyResponse — error frame in stream", () => {
  beforeEach(installMockXHR);
  afterEach(() => { uninstallMockXHR(); xhrTrigger = () => {}; });

  test("error frame in SSE → result.ok is false, reason:ai", async () => {
    const sseText =
      `data: ${JSON.stringify({ content: "Partial " })}\n\n` +
      `data: ${JSON.stringify({ error: "model overloaded" })}\n\n`;

    xhrTrigger = (xhr) => {
      xhr.readyState = 3;
      xhr.responseText = sseText;
      xhr.onreadystatechange?.();
      // do NOT advance to readyState=4; error frame settles the promise
    };

    const result = await streamLoopyResponse({
      question: "Error case?",
      score: mkScore(),
      consents: consentsOn(),
      accuracyScore: 50,
      historyDays: 30,
      patterns: NO_PATTERNS,
      handlers: { onDelta: () => {} },
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "ai");
    // Partial text that arrived before the error is preserved
    assert.equal(result.text, "Partial ");
  });
});

// ── Pure-function tests ───────────────────────────────────────────────────────

describe("buildLoopyNote — pure function", () => {
  test("renders stage label and accuracy correctly", () => {
    const note = buildLoopyNote({
      accuracyScore: 68,
      stage: "calibrating",
      stageLabel: "Kalibrierung",
      patterns: [],
    });
    assert.ok(note.includes("Kalibrierung"));
    assert.ok(note.includes("68/100"));
    assert.ok(note.includes("calibrating"));
  });

  test("includes top-3 patterns only", () => {
    const patterns: TwinPattern[] = Array.from({ length: 5 }, (_, i) => ({
      id: `p${i}`,
      title: `Muster ${i}`,
      description: `Beschreibung ${i}`,
      related_pillars: ["recover"],
      confidence: "Medium",
      evidence_count: 10,
      first_detected_at: "2026-01-01",
    }));

    const note = buildLoopyNote({
      accuracyScore: 80,
      stage: "established",
      stageLabel: "Etabliert",
      patterns,
    });

    // Only first 3 pattern titles should appear
    assert.ok(note.includes("Muster 0"));
    assert.ok(note.includes("Muster 1"));
    assert.ok(note.includes("Muster 2"));
    assert.ok(!note.includes("Muster 3"), "4th pattern must be excluded");
    assert.ok(!note.includes("Muster 4"), "5th pattern must be excluded");
  });

  test("no patterns section when patterns array is empty", () => {
    const note = buildLoopyNote({
      accuracyScore: 40,
      stage: "learning",
      stageLabel: "Lernphase",
      patterns: [],
    });
    assert.ok(!note.includes("Verhaltensmuster"), "should not include pattern header");
  });
});

describe("buildLoopyContextDTO — pure function", () => {
  test("builds a valid DTO from a score result", () => {
    const score = mkScore(78);
    const dto = buildLoopyContextDTO({
      score,
      accuracyScore: 55,
      historyDays: 40,
      patterns: [],
    });

    assert.equal(dto.score.total, 78);
    assert.equal(dto.score.category, "Balanced");
    assert.equal(typeof dto.score.confidence, "number");
    assert.equal(dto.pillars.recover, 74);
    assert.equal(dto.pillars.move, 70);
    assert.equal(dto.pillars.fuel, 68);
    assert.equal(dto.pillars.mind, 76);
    // note should be a non-empty string produced by buildLoopyNote
    assert.ok(typeof dto.note === "string" && dto.note.length > 0);
  });

  test("drivers are capped at 3", () => {
    const score = mkScore();
    // Add extra drivers to the fixture
    const extraDrivers: ScoreDriver[] = Array.from({ length: 6 }, (_, i) => ({
      direction: "negative" as const,
      pillar: "move" as const,
      metricKey: `metric${i}`,
      impact: -2,
      title: `Faktor ${i}`,
      explanation: `Erklärung ${i}`,
    }));
    score.drivers = extraDrivers;

    const dto = buildLoopyContextDTO({
      score,
      accuracyScore: 50,
      historyDays: 30,
      patterns: [],
    });

    assert.ok(dto.drivers !== undefined);
    assert.ok(dto.drivers!.length <= 3, "DTO must cap drivers at 3");
  });
});

describe("improveNow context — LLM and offline Coach name the same lever", () => {
  /** Score where Fuel is limiting (45) with hydration as the weakest metric. */
  function mkScoreWithWeakFuel(): ScoreResult {
    const score = mkScore();
    score.pillars.fuel = {
      key: "fuel",
      score: 45,
      metrics: [
        {
          key: "protein",
          label: "Protein",
          pillar: "fuel",
          weight: 0.15,
          rawValue: 70,
          displayValue: "70",
          direction: "higher_is_better",
          score: 70,
          explanation: "Protein bei 70.",
        },
        {
          key: "hydration",
          label: "Hydration",
          pillar: "fuel",
          weight: 0.15,
          rawValue: 22,
          displayValue: "22",
          direction: "higher_is_better",
          score: 22,
          explanation: "Hydration bei 22.",
        },
      ],
      confidence: 0.9,
      dataIncomplete: false,
      weight: 0.25,
    };
    return score;
  }

  test("buildLoopyContextDTO carries the deterministic improveNow briefing", () => {
    const score = mkScoreWithWeakFuel();
    const dto = buildLoopyContextDTO({
      score,
      accuracyScore: 50,
      historyDays: 30,
      patterns: [],
    });

    assert.ok(dto.improveNow, "DTO must carry improveNow");
    assert.deepEqual(
      dto.improveNow,
      buildImproveNowContext(score),
      "DTO improveNow must equal the deterministic helper output",
    );
    assert.equal(dto.improveNow!.pillar, "fuel");
    assert.equal(dto.improveNow!.weakestMetric?.key, "hydration");
    assert.ok(dto.improveNow!.actions.length > 0, "actions from the IMPROVE map are included");
  });

  test("offline Coach reply names the same metric and actions as improveNow", () => {
    const score = mkScoreWithWeakFuel();
    const improve = buildImproveNowContext(score);
    const res = generateCoachResponse(
      "Wie kann ich meinen Score jetzt verbessern?",
      score,
      [],
    );

    assert.ok(
      res.text.includes(improve.weakestMetric!.label),
      "offline reply names the same weakest metric",
    );
    for (const action of improve.actions) {
      assert.ok(res.text.includes(action), "offline reply contains the same action");
    }
  });
});
