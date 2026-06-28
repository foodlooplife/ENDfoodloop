/**
 * Unit tests for the server-side sensitive-data scrubber (src/lib/scrub.ts).
 *
 * Verifies the two core guarantees:
 *   1. PII / credentials in strings are redacted before they leave the process.
 *   2. Health-value keys (score, HRV, sleep, etc.) are redacted from objects,
 *      regardless of nesting depth or data shape.
 *
 * Run with: pnpm --filter @workspace/api-server run test
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { scrubString, scrubValue } from "./scrub.js";

// ---------------------------------------------------------------------------
// scrubString
// ---------------------------------------------------------------------------

describe("scrubString", () => {
  test("leaves a plain string untouched", () => {
    assert.equal(scrubString("hello world"), "hello world");
  });

  test("redacts a bare email address", () => {
    const out = scrubString("contact anna@example.com for help");
    assert.ok(!out.includes("anna@example.com"), "email must be gone");
    assert.ok(out.includes("[redacted-email]"), "placeholder must be present");
  });

  test("redacts multiple emails in one string", () => {
    const out = scrubString("a@a.com and b@b.org here");
    assert.equal((out.match(/\[redacted-email\]/g) ?? []).length, 2);
  });

  test("redacts Bearer token", () => {
    const out = scrubString("Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.abc");
    assert.ok(!out.includes("eyJhbGciOiJSUzI1NiJ9"), "token must be gone");
    assert.ok(out.includes("Bearer [redacted]"), "placeholder must be present");
  });

  test("redacts Bearer token (case-insensitive)", () => {
    const out = scrubString("bearer SOMETOKEN123");
    assert.ok(!out.includes("SOMETOKEN123"));
    assert.ok(out.includes("[redacted]"));
  });

  test("redacts email embedded in a Bearer token line", () => {
    const out = scrubString("user@host.com sent Bearer token123");
    assert.ok(!out.includes("user@host.com"));
    assert.ok(!out.includes("token123"));
  });
});

// ---------------------------------------------------------------------------
// scrubValue — primitive and null pass-through
// ---------------------------------------------------------------------------

describe("scrubValue — primitives", () => {
  test("numbers pass through", () => {
    assert.equal(scrubValue(42), 42);
  });

  test("booleans pass through", () => {
    assert.equal(scrubValue(true), true);
  });

  test("null passes through", () => {
    assert.equal(scrubValue(null), null);
  });

  test("undefined passes through", () => {
    assert.equal(scrubValue(undefined), undefined);
  });

  test("plain string is redact-scrubbed", () => {
    const out = scrubValue("hello test@x.com") as string;
    assert.ok(!out.includes("test@x.com"));
  });
});

// ---------------------------------------------------------------------------
// scrubValue — SENSITIVE_KEYS (credentials / PII)
// ---------------------------------------------------------------------------

describe("scrubValue — sensitive / credential keys", () => {
  const sensitiveKeys = [
    "authorization",
    "cookie",
    "set-cookie",
    "password",
    "passwd",
    "token",
    "secret",
    "apikey",
    "api_key",
    "session",
    "email",
    "phone",
    "address",
    "dsn",
  ];

  for (const key of sensitiveKeys) {
    test(`drops key "${key}" and replaces with [redacted]`, () => {
      const out = scrubValue({ [key]: "sensitive-value" }) as Record<string, unknown>;
      assert.equal(out[key], "[redacted]", `key=${key} must be [redacted]`);
    });
  }

  test("drops a key that CONTAINS a sensitive substring (case-insensitive)", () => {
    const out = scrubValue({ userEmail: "anna@x.com", AuthToken: "abc" }) as Record<string, unknown>;
    assert.equal(out["userEmail"], "[redacted]");
    assert.equal(out["AuthToken"], "[redacted]");
  });
});

// ---------------------------------------------------------------------------
// scrubValue — HEALTH_KEYS
// ---------------------------------------------------------------------------

describe("scrubValue — health-value keys", () => {
  const healthKeys = [
    "score",
    "hrv",
    "rhr",
    "heart",
    "sleep",
    "recovery",
    "recover",
    "readiness",
    "pillar",
    "mood",
    "stress",
    "soreness",
    "calorie",
    "kcal",
    "protein",
    "carb",
    "fat",
    "fiber",
    "weight",
    "bmi",
    "steps",
    "hydration",
    "caffeine",
    "vo2",
    "glucose",
    "spo2",
    "biological",
    "burnout",
  ];

  for (const key of healthKeys) {
    test(`drops health key "${key}"`, () => {
      const out = scrubValue({ [key]: 99 }) as Record<string, unknown>;
      assert.equal(out[key], "[redacted]", `health key=${key} must be [redacted]`);
    });
  }

  test("drops a key that CONTAINS a health substring", () => {
    const out = scrubValue({
      biologicalScore: 82,
      hrvValue: 55,
      sleepDuration: 420,
      recoveryIndex: 4,
    }) as Record<string, unknown>;
    assert.equal(out["biologicalScore"], "[redacted]");
    assert.equal(out["hrvValue"], "[redacted]");
    assert.equal(out["sleepDuration"], "[redacted]");
    assert.equal(out["recoveryIndex"], "[redacted]");
  });

  test("safe (non-health) keys survive", () => {
    const out = scrubValue({ event: "screen_view", screen: "today" }) as Record<string, unknown>;
    assert.equal(out["event"], "screen_view");
    assert.equal(out["screen"], "today");
  });
});

// ---------------------------------------------------------------------------
// scrubValue — nested objects and arrays
// ---------------------------------------------------------------------------

describe("scrubValue — nesting and arrays", () => {
  test("scrubs health keys one level deep", () => {
    const out = scrubValue({ user: { score: 80, name: "Anna" } }) as Record<string, unknown>;
    const user = out["user"] as Record<string, unknown>;
    assert.equal(user["score"], "[redacted]");
    assert.equal(user["name"], "Anna");
  });

  test("scrubs health keys deeply nested", () => {
    const out = scrubValue({
      a: { b: { c: { d: { hrv: 55, label: "deep" } } } },
    }) as Record<string, unknown>;
    const d = ((((out as any).a as any).b as any).c as any).d as Record<string, unknown>;
    assert.equal(d["hrv"], "[redacted]");
    assert.equal(d["label"], "deep");
  });

  test("limits recursion depth and returns [depth-limited]", () => {
    // Build an object nested 8 levels deep (beyond the depth=6 limit)
    let obj: unknown = { healthValue: 99 };
    for (let i = 0; i < 8; i++) obj = { child: obj };
    const out = scrubValue(obj) as Record<string, unknown>;
    // At depth 7 the value should be "[depth-limited]"
    let node = out as Record<string, unknown>;
    let depth = 0;
    while (node["child"] && depth < 10) {
      if (node["child"] === "[depth-limited]") {
        assert.ok(true, "depth-limited sentinel found");
        return;
      }
      node = node["child"] as Record<string, unknown>;
      depth++;
    }
    assert.fail("Expected [depth-limited] sentinel not found");
  });

  test("scrubs health keys inside an array of objects", () => {
    const out = scrubValue([
      { event: "workout_logged", score: 80 },
      { event: "meal_logged", calorie: 500 },
    ]) as Array<Record<string, unknown>>;
    assert.equal(out[0]["score"], "[redacted]");
    assert.equal(out[1]["calorie"], "[redacted]");
    assert.equal(out[0]["event"], "workout_logged");
    assert.equal(out[1]["event"], "meal_logged");
  });

  test("caps arrays at 100 items (does not throw on large arrays)", () => {
    const large = Array.from({ length: 200 }, (_, i) => ({ idx: i }));
    const out = scrubValue(large) as unknown[];
    assert.equal(out.length, 100);
  });

  test("original object is not mutated", () => {
    const input = { score: 80, event: "test" };
    scrubValue(input);
    assert.equal(input.score, 80, "source must not be mutated");
  });
});

// ---------------------------------------------------------------------------
// scrubString — health-metric patterns in free-text strings
// ---------------------------------------------------------------------------

describe("scrubString — health-metric redaction in free-text", () => {
  const healthPatterns: [string, string][] = [
    ["score=82",       "score with = separator"],
    ["score: 82",      "score with : separator"],
    ["hrv=55",         "hrv with = separator"],
    ["hrv: 55",        "hrv with : separator"],
    ["sleep=420",      "sleep duration"],
    ["calories=2000",  "calorie count (plural)"],
    ["calorie=500",    "calorie count (singular)"],
    ["weight=72.5",    "weight with decimal"],
    ["bmi=23.1",       "bmi"],
    ["steps=8500",     "steps"],
    ["glucose=95",     "blood glucose"],
    ["spo2=98",        "blood oxygen"],
    ["hydration=2.5",  "hydration level"],
    ["caffeine=200",   "caffeine amount"],
    ["recovery=4",     "recovery score"],
    ["readiness=78",   "readiness score"],
    ["mood=3",         "mood value"],
    ["stress=2",       "stress level"],
    ["burnout=0.4",    "burnout index"],
    ["soreness=3",     "soreness rating"],
    ["protein=150",    "protein grams"],
    ["carbs=200",      "carb grams (plural)"],
    ["fat=60",         "fat grams"],
    ["fiber=30",       "fiber grams"],
    ["kcal=2100",      "kcal count"],
    ["vo2max=48",      "vo2max"],
    ["vo2=48",         "vo2"],
    ["biological=82",  "biological score"],
  ];

  for (const [pattern, label] of healthPatterns) {
    test(`redacts "${pattern}" (${label})`, () => {
      const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const out = scrubString(`debug: ${pattern} end`);
      assert.ok(!new RegExp(escaped).test(out), `pattern "${pattern}" must be gone — ${label}`);
      assert.ok(out.includes("[redacted]"), `[redacted] placeholder must appear for ${label}`);
    });
  }

  test("plain word 'score' without a numeric value is NOT redacted", () => {
    const msg = "failed to calculate score for the user";
    assert.equal(scrubString(msg), msg, "plain text without key=value must be untouched");
  });

  test("plain word 'weight' without a numeric value is NOT redacted", () => {
    const msg = "weight calculation failed in module";
    assert.equal(scrubString(msg), msg, "plain text without key=value must be untouched");
  });

  test("email + health metric in same string — both are redacted", () => {
    const out = scrubString("Error for anna@example.com: score=82 hrv=55");
    assert.ok(!out.includes("anna@example.com"), "email must be gone");
    assert.ok(!out.match(/score=\d+/), "score must be gone");
    assert.ok(!out.match(/hrv=\d+/), "hrv must be gone");
    assert.ok(out.includes("[redacted-email]"), "email placeholder must appear");
    assert.ok(out.includes("[redacted]"), "health placeholder must appear");
  });

  test("health metric in a realistic stack trace line is redacted", () => {
    const line = "  at computeScore (scoreEngine.ts:42) score=82 hrv=55 sleep=420";
    const out = scrubString(line);
    assert.ok(!out.match(/score=\d+/), "score=NN must be gone");
    assert.ok(!out.match(/hrv=\d+/), "hrv=NN must be gone");
    assert.ok(!out.match(/sleep=\d+/), "sleep=NN must be gone");
    assert.ok(out.includes("at computeScore"), "stack frame label must survive");
  });

  test("matches health terms case-insensitively (SCORE=82, HRV: 55)", () => {
    const out = scrubString("SCORE=82 HRV: 55");
    assert.ok(!out.includes("82"), "uppercase SCORE=82 must be redacted");
    assert.ok(!out.includes("55"), "uppercase HRV: 55 must be redacted");
  });
});

// ---------------------------------------------------------------------------
// Regression: a realistic telemetry-event payload passes through clean
// ---------------------------------------------------------------------------

describe("scrubValue — realistic event payloads", () => {
  test("a typical Sentry breadcrumb with no health data survives intact", () => {
    const payload = {
      event: "screen_view",
      screen: "today",
      timestamp: "2026-06-28T10:00:00Z",
      platform: "ios",
    };
    const out = scrubValue(payload) as Record<string, unknown>;
    assert.equal(out["event"], "screen_view");
    assert.equal(out["screen"], "today");
    assert.equal(out["platform"], "ios");
  });

  test("a payload with sneaked-in health fields is fully sanitized", () => {
    const payload = {
      event: "api_error",
      userId: "usr_123",
      biologicalScore: 82,
      hrv: 55,
      sleepDuration: 420,
      pillarScores: { recover: 78, move: 85, fuel: 72, mind: 66 },
      errorMessage: "something went wrong",
      email: "anna@foodloop.life",
    };
    const out = scrubValue(payload) as Record<string, unknown>;
    assert.equal(out["biologicalScore"], "[redacted]");
    assert.equal(out["hrv"], "[redacted]");
    assert.equal(out["sleepDuration"], "[redacted]");
    assert.equal(out["pillarScores"], "[redacted]");
    assert.equal(out["email"], "[redacted]");
    // safe fields survive
    assert.equal(out["event"], "api_error");
    assert.equal(out["userId"], "usr_123");
    assert.equal(out["errorMessage"], "something went wrong");
  });
});
