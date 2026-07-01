/**
 * Unit tests for the app-side analytics privacy guarantees.
 *
 * Verifies:
 *   1. Consent / key gate — no events fire without both.
 *   2. Consent revocation immediately stops events and clears identity.
 *   3. HEALTH_KEY_DENYLIST — all known health field names are stripped from
 *      every event payload before it reaches the network.
 *   4. Only primitive values (string / number / boolean) survive; objects and
 *      arrays are silently dropped.
 *   5. Every event in the typed AnalyticsEventMap catalog produces a payload
 *      free of health data.
 *   6. errorScrub — the free-text scrubber used by clientTelemetry redacts
 *      emails and health-metric key=value patterns.
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import assert from "node:assert/strict";
import { test, describe, beforeEach, mock } from "node:test";

// ---------------------------------------------------------------------------
// Mock global fetch BEFORE importing analytics so track() can be tested.
// We capture the serialized body of every call.
// ---------------------------------------------------------------------------

interface CapturedCall {
  url: string;
  body: Record<string, unknown>;
}

const capturedCalls: CapturedCall[] = [];

global.fetch = mock.fn(async (url: unknown, init?: { body?: string }) => {
  capturedCalls.push({
    url: String(url),
    body: JSON.parse(init?.body ?? "{}") as Record<string, unknown>,
  });
  return new Response(null, { status: 200 });
}) as unknown as typeof fetch;

// Mock __DEV__ (React Native global — not present in Node).
(global as unknown as Record<string, unknown>).__DEV__ = false;

import {
  analyticsEnabled,
  identifyUser,
  initAnalytics,
  setAnalyticsConsent,
  track,
  type AnalyticsEventMap,
  type HealthKeysOf,
  type NoHealthKeys,
} from "./analytics.js";

// ---------------------------------------------------------------------------
// Compile-time guard (verified by `pnpm run typecheck`, not at runtime).
//
// These type-level assertions prove the NoHealthKeys / HealthKeysOf utilities
// reject health-sounding property names at compile time, so a developer can't
// add e.g. `{ recoveryScore: number }` to an analytics event and have it slip
// past review on the assumption the runtime scrubber will catch it. If the
// guard ever stops working, the `@ts-expect-error` lines below become unused
// and typecheck fails.
// ---------------------------------------------------------------------------

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// Safe keys are detected as having no health-sounding names.
type _SafeKeysAreClean = Expect<
  Equal<HealthKeysOf<{ kind: string; slot: string; items: number }>, never>
>;

// Health-sounding names (incl. compound, mixed-case) are flagged.
type _HealthKeysAreFlagged = Expect<
  Equal<
    HealthKeysOf<{ recoveryScore: number; hrvReading: number; kind: string }>,
    "recoveryScore" | "hrvReading"
  >
>;

// NoHealthKeys passes safe property bags through unchanged.
type _SafePropsUnchanged = Expect<
  Equal<NoHealthKeys<{ kind: string }>, { kind: string }>
>;

// A health-sounding key declared through NoHealthKeys is a compile error at use.
const _badEvent: NoHealthKeys<{ recoveryScore: number }> = {
  // @ts-expect-error — `recoveryScore` is health-sounding and must be rejected.
  recoveryScore: 82,
};
void _badEvent;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function enableAnalytics() {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "phc_test_key_fake";
  initAnalytics();
  setAnalyticsConsent(true);
  identifyUser("test-user-123");
}

function disableAnalytics() {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "";
  initAnalytics();
  setAnalyticsConsent(false);
}

function lastCall(): Record<string, unknown> {
  const call = capturedCalls[capturedCalls.length - 1];
  assert.ok(call, "Expected at least one fetch call");
  return call.body;
}

function flush(ms = 20): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------------------------------------------------------------------------
// HEALTH_KEY_DENYLIST copy — every key that must never reach the wire.
// ---------------------------------------------------------------------------

const KNOWN_HEALTH_KEYS = [
  "score", "hrv", "rhr", "heart", "sleep", "recovery", "recover",
  "readiness", "pillar", "mood", "stress", "soreness", "focus",
  "calorie", "kcal", "protein", "carb", "fat", "fiber", "weight",
  "bmi", "steps", "hydration", "caffeine", "vo2", "glucose",
  "bloodpressure", "spo2", "temperature", "metric", "burnout",
];

// ---------------------------------------------------------------------------
// Consent / key gate
// ---------------------------------------------------------------------------

describe("analytics — consent & key gate", () => {
  beforeEach(() => capturedCalls.splice(0));

  test("analyticsEnabled() is false without a key, even with consent", () => {
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    initAnalytics();
    setAnalyticsConsent(true);
    assert.equal(analyticsEnabled(), false, "no key → no-op regardless of consent");
  });

  test("analyticsEnabled() is false with a key but without consent", () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
    initAnalytics();
    setAnalyticsConsent(false);
    assert.equal(analyticsEnabled(), false, "consent required");
  });

  test("analyticsEnabled() is true when key is set AND consent is granted", () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
    initAnalytics();
    setAnalyticsConsent(true);
    assert.equal(analyticsEnabled(), true);
  });

  test("no fetch call when consent is off", async () => {
    disableAnalytics();
    track("score_viewed");
    await flush();
    assert.equal(capturedCalls.length, 0);
  });

  test("no fetch call when key is empty (even with consent)", async () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "";
    initAnalytics();
    setAnalyticsConsent(true);
    track("score_viewed");
    await flush();
    assert.equal(capturedCalls.length, 0);
  });

  test("track() fires exactly once when consent is active", async () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
    initAnalytics();
    setAnalyticsConsent(true);
    identifyUser("user-abc");
    track("score_viewed");
    await flush();
    assert.equal(capturedCalls.length, 1, "one fetch call with consent");
  });

  test("track() never fires when both consent and key are absent", async () => {
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    initAnalytics();
    setAnalyticsConsent(false);
    track("onboarding_started");
    track("meal_logged", { slot: "lunch" });
    await flush();
    assert.equal(capturedCalls.length, 0, "no fetch without key or consent");
  });
});

// ---------------------------------------------------------------------------
// Consent revocation (GDPR critical)
// ---------------------------------------------------------------------------

describe("analytics — consent revocation", () => {
  beforeEach(() => {
    capturedCalls.splice(0);
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
    initAnalytics();
    setAnalyticsConsent(false);
    identifyUser(null);
  });

  test("track() stops calling fetch immediately after consent is revoked", async () => {
    setAnalyticsConsent(true);
    identifyUser("user-abc");

    track("daily_plan_viewed");
    await flush();
    assert.equal(capturedCalls.length, 1, "first event fires with consent");

    setAnalyticsConsent(false);

    track("score_viewed");
    track("workout_logged", { kind: "strength" });
    await flush();
    assert.equal(capturedCalls.length, 1, "no further fetch calls after revocation");
  });

  test("setAnalyticsConsent(false) clears in-memory identity (distinctId reset)", async () => {
    setAnalyticsConsent(true);
    identifyUser("user-xyz");

    setAnalyticsConsent(false);
    setAnalyticsConsent(true);

    track("score_viewed");
    await flush();

    const call = capturedCalls[capturedCalls.length - 1];
    assert.ok(call, "fetch was called");
    assert.notEqual(
      call.body["distinct_id"],
      "user-xyz",
      "revocation must have cleared the user-specific distinctId",
    );
  });

  test("safe event properties survive after re-granting consent", async () => {
    setAnalyticsConsent(true);
    track("purchase_completed", { items: 2, cents: 4999, usedCredit: false });
    await flush();

    const props = lastCall()["properties"] as Record<string, unknown>;
    assert.ok("items" in props, "safe key 'items' is kept");
    assert.ok("cents" in props, "safe key 'cents' is kept");
  });
});

// ---------------------------------------------------------------------------
// Health keys stripped from event properties
// ---------------------------------------------------------------------------

describe("analytics — health keys are stripped from event properties", () => {
  beforeEach(() => {
    capturedCalls.splice(0);
    enableAnalytics();
  });

  for (const key of KNOWN_HEALTH_KEYS) {
    test(`health key "${key}" is stripped`, async () => {
      (track as Function)("workout_logged", { [key]: 99, kind: "run" });
      await flush();
      const props = lastCall()["properties"] as Record<string, unknown>;
      assert.ok(!(key in props), `key "${key}" must not appear in sent properties`);
      assert.equal(props["kind"], "run");
    });
  }

  test("compound key containing a health word is stripped", async () => {
    (track as Function)("workout_logged", {
      biologicalScore: 82, hrvReading: 55, sleepHours: 7, kind: "strength",
    });
    await flush();
    const props = lastCall()["properties"] as Record<string, unknown>;
    assert.ok(!("biologicalScore" in props));
    assert.ok(!("hrvReading" in props));
    assert.ok(!("sleepHours" in props));
    assert.equal(props["kind"], "strength");
  });

  test("null / undefined values are dropped", async () => {
    (track as Function)("workout_logged", { kind: null, mode: undefined, label: "ok" });
    await flush();
    const props = lastCall()["properties"] as Record<string, unknown>;
    assert.ok(!("kind" in props));
    assert.ok(!("mode" in props));
    assert.equal(props["label"], "ok");
  });

  test("object values are dropped (only primitives survive)", async () => {
    (track as Function)("workout_logged", {
      kind: "run",
      nestedObject: { hrv: 55, label: "sneaky" },
      arrayValue: [1, 2, 3],
    });
    await flush();
    const props = lastCall()["properties"] as Record<string, unknown>;
    assert.ok(!("nestedObject" in props), "nested object must be dropped");
    assert.ok(!("arrayValue" in props), "array must be dropped");
    assert.equal(props["kind"], "run");
  });
});

// ---------------------------------------------------------------------------
// All catalog events are health-data-free
// ---------------------------------------------------------------------------

describe("analytics — all catalog events are health-data-free", () => {
  beforeEach(() => {
    capturedCalls.splice(0);
    enableAnalytics();
  });

  const catalogSamples: {
    [E in keyof AnalyticsEventMap]: AnalyticsEventMap[E] & Record<string, unknown>;
  } = {
    onboarding_started: {},
    onboarding_completed: { goal: "Gewicht verlieren", trainingLevel: "beginner" },
    onboarding_plan_screen_viewed: {},
    onboarding_plan_selected_free: {},
    onboarding_plan_selected_athlete: {},
    onboarding_plan_selected_longevity: {},
    compare_features_opened: {},
    test_plan_activated: { tier: "athlete" },
    test_plan_switched: { tier: "longevity" },
    onboarding_plan_confirmed: { tier: "free" },
    premium_feature_clicked: { feature: "ai_coach" },
    trial_started: { feature: "ai_coach_chat" },
    health_source_connected: { source: "apple_health" },
    daily_plan_viewed: {},
    score_viewed: {},
    workout_logged: { kind: "strength" },
    meal_logged: { slot: "lunch" },
    recovery_mode_activated: { mode: "light" },
    challenge_joined: { challengeId: "ch_abc123" },
    purchase_completed: { items: 3, cents: 2999, usedCredit: true },
    subscription_started: { plan: "premium_monthly" },
    connect_booking_created: { category: "yoga" },
    feed_post_created: { topic: "move" },
    paywall_trigger_cta: { trigger: "protocol_complete" },
    demo_mode_started: {},
  };

  for (const [eventName, props] of Object.entries(catalogSamples)) {
    test(`catalog event "${eventName}" produces no health keys`, async () => {
      const injectedProps = { ...props, score: 82, hrv: 55, sleepDuration: 420 };
      (track as Function)(eventName, injectedProps);
      await flush();
      const sentProps = lastCall()["properties"] as Record<string, unknown>;

      for (const healthKey of KNOWN_HEALTH_KEYS) {
        const leaked = Object.keys(sentProps).filter((k) =>
          k.toLowerCase().includes(healthKey),
        );
        assert.equal(
          leaked.length, 0,
          `event "${eventName}": health key(s) [${leaked.join(", ")}] leaked into sent properties`,
        );
      }
      assert.equal(lastCall()["event"], eventName);
    });
  }

  test("no health key is present in the $lib or platform meta-props", async () => {
    track("score_viewed");
    await flush();
    const props = lastCall()["properties"] as Record<string, unknown>;
    assert.equal(props["$lib"], "foodloop-mobile");
    assert.ok(typeof props["platform"] === "string");
    for (const healthKey of KNOWN_HEALTH_KEYS) {
      const leaked = Object.keys(props).filter((k) => k.toLowerCase().includes(healthKey));
      assert.equal(leaked.length, 0, `meta-prop leaked health key: ${leaked.join(", ")}`);
    }
  });
});

// ---------------------------------------------------------------------------
// errorScrub — the shared free-text scrubber used by clientTelemetry
//
// clientTelemetry.ts imports expo-constants which chains through react-native;
// tsx cannot process that in a plain Node test runner. The scrubbing logic was
// extracted into lib/errorScrub.ts (no native dependencies) and imported by
// clientTelemetry.ts. These tests exercise the real module directly.
// ---------------------------------------------------------------------------

import { scrubText, HEALTH_METRIC_RE, MAX_LEN } from "./errorScrub.js";

describe("errorScrub — email and PII redaction", () => {
  test("email in error message is redacted", () => {
    const out = scrubText("Failed for user anna@example.com — please retry");
    assert.ok(out !== undefined);
    assert.ok(!out.includes("anna@example.com"), "email must be gone");
    assert.ok(out.includes("[redacted-email]"), "placeholder must be present");
  });

  test("multiple emails in a stack trace are all redacted", () => {
    const out = scrubText("Error from a@x.com forwarded to b@y.org") ?? "";
    assert.equal((out.match(/\[redacted-email\]/g) ?? []).length, 2);
    assert.ok(!out.includes("@x.com"));
    assert.ok(!out.includes("@y.org"));
  });

  test("undefined input returns undefined (payload field is omitted)", () => {
    assert.equal(scrubText(undefined), undefined);
  });

  test("empty string returns undefined", () => {
    assert.equal(scrubText(""), undefined);
  });

  test("plain message without PII passes through unchanged", () => {
    const msg = "TypeError: cannot read property 'x' of undefined";
    assert.equal(scrubText(msg), msg);
  });
});

describe("errorScrub — health-metric redaction in free-text strings", () => {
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
    test(`redacts "${pattern}" (${label}) from error message`, () => {
      const msg = `debug dump: ${pattern} logged`;
      const out = scrubText(msg) ?? "";
      const numericPart = pattern.split(/[:=]/)[1].trim();
      const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      assert.ok(!new RegExp(escaped).test(out), `pattern "${pattern}" must be gone — ${label}`);
      assert.ok(out.includes("[redacted]"), `[redacted] placeholder must appear for ${label}`);
    });
  }

  test("health metric in a realistic stack trace line is redacted", () => {
    const line = "  at computeScore (scoreEngine.ts:42) score=82 hrv=55 sleep=420";
    const out = scrubText(line) ?? "";
    assert.ok(!out.match(/score=\d+/), "score=NN must be gone");
    assert.ok(!out.match(/hrv=\d+/), "hrv=NN must be gone");
    assert.ok(!out.match(/sleep=\d+/), "sleep=NN must be gone");
    assert.ok(out.includes("at computeScore"), "stack frame must survive");
  });

  test("plain word 'score' without a numeric value is NOT redacted", () => {
    const msg = "failed to calculate score for the user";
    assert.equal(scrubText(msg), msg, "plain text without key=value is untouched");
  });

  test("plain word 'weight' without a numeric value is NOT redacted", () => {
    const msg = "weight calculation failed in module";
    assert.equal(scrubText(msg), msg, "plain text without key=value is untouched");
  });

  test("email + health metric in same string — both are redacted", () => {
    const msg = "Error for user anna@example.com: score=82 hrv=55";
    const out = scrubText(msg) ?? "";
    assert.ok(!out.includes("anna@example.com"), "email must be gone");
    assert.ok(!out.match(/score=\d+/), "score must be gone");
    assert.ok(!out.match(/hrv=\d+/), "hrv must be gone");
    assert.ok(out.includes("[redacted-email]"), "email placeholder must appear");
    assert.ok(out.includes("[redacted]"), "health placeholder must appear");
  });
});

describe("errorScrub — truncation", () => {
  test("output is truncated to MAX_LEN (4000) by default", () => {
    const out = scrubText("x".repeat(5000));
    assert.ok(out !== undefined);
    assert.ok(out.length <= MAX_LEN, `length ${out.length} exceeds ${MAX_LEN}`);
  });

  test("custom limit is honoured (message field uses 1000)", () => {
    const out = scrubText("x".repeat(2000), 1000);
    assert.ok(out !== undefined);
    assert.ok(out.length <= 1000);
  });
});

describe("errorScrub — HEALTH_METRIC_RE export is the authoritative pattern", () => {
  test("the exported regex is a RegExp", () => {
    assert.ok(HEALTH_METRIC_RE instanceof RegExp, "HEALTH_METRIC_RE must be a RegExp");
  });

  test("the regex has global and case-insensitive flags", () => {
    assert.ok(HEALTH_METRIC_RE.flags.includes("g"), "must be global");
    assert.ok(HEALTH_METRIC_RE.flags.includes("i"), "must be case-insensitive");
  });

  test("the regex matches uppercase health terms (case-insensitive)", () => {
    HEALTH_METRIC_RE.lastIndex = 0;
    assert.ok(HEALTH_METRIC_RE.test("SCORE=82"), "must match uppercase SCORE=82");
    HEALTH_METRIC_RE.lastIndex = 0;
    assert.ok(HEALTH_METRIC_RE.test("HRV: 55"), "must match uppercase HRV: 55");
  });
});
