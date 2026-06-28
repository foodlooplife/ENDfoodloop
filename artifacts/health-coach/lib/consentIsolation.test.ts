/**
 * Consent isolation tests — Privacy Center cross-block safety.
 *
 * The Privacy Center has 10 consent blocks (A–J), each gating a different
 * feature (analytics = G, AI coach = J, partner recommendations = F,
 * prevention sharing = H, push reminders = I, …). A regression that let
 * revoking one block accidentally read or mutate another would silently
 * disable a feature the user never touched (e.g. turning off analytics
 * disabling the LLM coach).
 *
 * These tests exercise the REAL gate code paths used by the app:
 *   - `toggleConsentBlock` — the pure reducer behind `toggleConsent` in
 *     FoodLoopContext.
 *   - the per-feature selectors (`analyticsConsentGranted`,
 *     `aiProcessingConsentGranted`, …) that every consumer reads through.
 *   - `canSharePreventionData` (preventionHub) and the shop engine's partner
 *     gate via `partnerRecommendationsConsentGranted`.
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import {
  CONSENT_BLOCK_IDS,
  analyticsConsentGranted,
  aiProcessingConsentGranted,
  isConsentEnabled,
  partnerRecommendationsConsentGranted,
  preventionSharingConsentGranted,
  pushRemindersConsentGranted,
  setConsentEnabled,
  toggleConsentBlock,
} from "./consentGates.js";
import { defaultConsents } from "./demoData.js";
import { canSharePreventionData } from "./preventionHub.js";
import type { ConsentBlock } from "./types.js";

// All Privacy Center block ids, taken from the actual default catalog so the
// test follows whatever blocks ship in the app.
const ALL_IDS = defaultConsents.map((b) => b.id);

// A fresh deep copy of the default consents for each test (never mutate shared
// state).
function freshConsents(): ConsentBlock[] {
  return defaultConsents.map((b) => ({ ...b }));
}

// Map a block id → the feature selector that is supposed to read ONLY that
// block. Used to assert that flipping block X moves feature X and nothing else.
const FEATURE_SELECTORS: Record<string, (c: ConsentBlock[]) => boolean> = {
  [CONSENT_BLOCK_IDS.partnerRecommendations]: partnerRecommendationsConsentGranted,
  [CONSENT_BLOCK_IDS.anonymousResearch]: analyticsConsentGranted,
  [CONSENT_BLOCK_IDS.prevention]: preventionSharingConsentGranted,
  [CONSENT_BLOCK_IDS.pushReminders]: pushRemindersConsentGranted,
  [CONSENT_BLOCK_IDS.aiProcessing]: aiProcessingConsentGranted,
};

// ---------------------------------------------------------------------------
// The catalog itself is well-formed
// ---------------------------------------------------------------------------

describe("consent catalog — unique, complete block ids", () => {
  test("every default block has a unique id", () => {
    assert.equal(new Set(ALL_IDS).size, ALL_IDS.length, "block ids must be unique");
  });

  test("CONSENT_BLOCK_IDS maps to ids that exist in the default catalog", () => {
    for (const id of Object.values(CONSENT_BLOCK_IDS)) {
      assert.ok(ALL_IDS.includes(id), `block id "${id}" must exist in defaultConsents`);
    }
  });

  test("feature selectors mirror the server machine consent ids G & J", () => {
    // Block G == anonymous_research, block J == ai_processing (server mirror).
    assert.equal(CONSENT_BLOCK_IDS.anonymousResearch, "G");
    assert.equal(CONSENT_BLOCK_IDS.aiProcessing, "J");
  });
});

// ---------------------------------------------------------------------------
// toggleConsentBlock only ever touches the targeted block
// ---------------------------------------------------------------------------

describe("toggleConsentBlock — only the targeted block changes", () => {
  for (const targetId of ALL_IDS) {
    test(`toggling block "${targetId}" flips it and leaves every other block untouched`, () => {
      const before = freshConsents();
      const after = toggleConsentBlock(before, targetId);

      const beforeById = new Map(before.map((b) => [b.id, b]));
      for (const block of after) {
        const original = beforeById.get(block.id)!;
        if (block.id === targetId) {
          assert.equal(
            block.enabled,
            !original.enabled,
            `target block "${targetId}" must flip`,
          );
        } else {
          assert.equal(
            block.enabled,
            original.enabled,
            `untouched block "${block.id}" must NOT change when toggling "${targetId}"`,
          );
        }
      }
    });
  }

  test("toggleConsentBlock does not mutate the input array", () => {
    const before = freshConsents();
    const snapshot = before.map((b) => ({ ...b }));
    toggleConsentBlock(before, "G");
    assert.deepEqual(before, snapshot, "input array must remain unchanged");
  });

  test("toggling an unknown id changes nothing", () => {
    const before = freshConsents();
    const after = toggleConsentBlock(before, "ZZZ");
    assert.deepEqual(after, before, "unknown id is a no-op");
  });
});

// ---------------------------------------------------------------------------
// Each feature selector reads ONLY its own block
// ---------------------------------------------------------------------------

describe("feature selectors — each reads exactly one block", () => {
  for (const [gateId, selector] of Object.entries(FEATURE_SELECTORS)) {
    test(`selector for block "${gateId}" only reacts to that block`, () => {
      // Start from a known baseline where the gate block is OFF.
      let consents = setConsentEnabled(freshConsents(), gateId, false);
      assert.equal(selector(consents), false, `gate "${gateId}" should read false when off`);

      // Flipping ANY other block must NOT change this selector's answer.
      for (const otherId of ALL_IDS) {
        if (otherId === gateId) continue;
        const toggled = toggleConsentBlock(consents, otherId);
        assert.equal(
          selector(toggled),
          false,
          `toggling "${otherId}" must not flip the "${gateId}" gate`,
        );
      }

      // Flipping the gate's own block DOES change its answer.
      consents = setConsentEnabled(consents, gateId, true);
      assert.equal(selector(consents), true, `gate "${gateId}" should read true when on`);
    });
  }
});

// ---------------------------------------------------------------------------
// The specific regressions called out in the task
// ---------------------------------------------------------------------------

describe("explicit cross-block regressions", () => {
  test("revoking analytics (G) does NOT change ai_processing (J) consent", () => {
    // Both on to begin with.
    let consents = setConsentEnabled(freshConsents(), CONSENT_BLOCK_IDS.anonymousResearch, true);
    consents = setConsentEnabled(consents, CONSENT_BLOCK_IDS.aiProcessing, true);
    assert.equal(aiProcessingConsentGranted(consents), true);

    // Revoke analytics (G).
    const afterRevokeG = setConsentEnabled(
      consents,
      CONSENT_BLOCK_IDS.anonymousResearch,
      false,
    );

    assert.equal(analyticsConsentGranted(afterRevokeG), false, "G is now off");
    assert.equal(
      aiProcessingConsentGranted(afterRevokeG),
      true,
      "J (ai_processing) must stay ON — the LLM coach is unaffected",
    );
  });

  test("revoking ai_processing (J) does NOT change anonymous_research (G) state", () => {
    let consents = setConsentEnabled(freshConsents(), CONSENT_BLOCK_IDS.anonymousResearch, true);
    consents = setConsentEnabled(consents, CONSENT_BLOCK_IDS.aiProcessing, true);
    assert.equal(analyticsConsentGranted(consents), true);

    const afterRevokeJ = setConsentEnabled(
      consents,
      CONSENT_BLOCK_IDS.aiProcessing,
      false,
    );

    assert.equal(aiProcessingConsentGranted(afterRevokeJ), false, "J is now off");
    assert.equal(
      analyticsConsentGranted(afterRevokeJ),
      true,
      "G (anonymous_research) must stay ON — analytics is unaffected",
    );
  });

  test("revoking partner recommendations (F) does NOT change prevention (H) or AI (J)", () => {
    let consents = setConsentEnabled(freshConsents(), CONSENT_BLOCK_IDS.partnerRecommendations, true);
    consents = setConsentEnabled(consents, CONSENT_BLOCK_IDS.prevention, true);
    consents = setConsentEnabled(consents, CONSENT_BLOCK_IDS.aiProcessing, true);

    const afterRevokeF = setConsentEnabled(
      consents,
      CONSENT_BLOCK_IDS.partnerRecommendations,
      false,
    );

    assert.equal(partnerRecommendationsConsentGranted(afterRevokeF), false, "F is now off");
    assert.equal(canSharePreventionData(afterRevokeF), true, "H sharing must be unaffected");
    assert.equal(aiProcessingConsentGranted(afterRevokeF), true, "J must be unaffected");
  });

  test("revoking prevention (H) does NOT change partner (F) or push (I)", () => {
    let consents = setConsentEnabled(freshConsents(), CONSENT_BLOCK_IDS.prevention, true);
    consents = setConsentEnabled(consents, CONSENT_BLOCK_IDS.partnerRecommendations, true);
    consents = setConsentEnabled(consents, CONSENT_BLOCK_IDS.pushReminders, true);

    const afterRevokeH = setConsentEnabled(consents, CONSENT_BLOCK_IDS.prevention, false);

    assert.equal(canSharePreventionData(afterRevokeH), false, "H is now off");
    assert.equal(partnerRecommendationsConsentGranted(afterRevokeH), true, "F unaffected");
    assert.equal(pushRemindersConsentGranted(afterRevokeH), true, "I unaffected");
  });
});

// ---------------------------------------------------------------------------
// Selector defaults survive a missing block (returning users)
// ---------------------------------------------------------------------------

describe("selector defaults when a block is absent", () => {
  test("opt-in gates default to false, partner recommendations defaults to true", () => {
    const none: ConsentBlock[] = [];
    assert.equal(analyticsConsentGranted(none), false);
    assert.equal(aiProcessingConsentGranted(none), false);
    assert.equal(preventionSharingConsentGranted(none), false);
    assert.equal(pushRemindersConsentGranted(none), false);
    assert.equal(partnerRecommendationsConsentGranted(none), true);
  });

  test("isConsentEnabled honours the supplied fallback", () => {
    assert.equal(isConsentEnabled([], "G", true), true, "fallback true honoured");
    assert.equal(isConsentEnabled([], "G", false), false, "fallback false honoured");
  });
});
