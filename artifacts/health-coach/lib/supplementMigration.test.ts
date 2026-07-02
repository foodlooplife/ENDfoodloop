// Regression tests for the legacy supplement → userSupplements migration —
// the pure logic used by the AsyncStorage hydrate path in FoodLoopContext.
// Guards existing users' supplement stacks against silent data loss on
// future refactorings (analog to routineMigration.test.ts).
// Pure logic, no RN imports — runs via `node --import tsx --test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { migrateUserSupplements } from "./supplementMigration";
import type { CustomSupplement } from "./types";

// ── Fixtures ─────────────────────────────────────────────────────────────────

const STRUCTURED: CustomSupplement[] = [
  { id: "supp-1", name: "Kreatin", targetAmount: 5, unit: "g" },
];

const LEGACY_STRUCTURED: CustomSupplement[] = [
  { id: "legacy-1", name: "Zink", targetAmount: 1, unit: "Kapsel" },
];

// ── userSupplements key wins (key-presence semantics) ────────────────────────

test("present userSupplements key wins over any legacy data", () => {
  const out = migrateUserSupplements({
    userSupplements: STRUCTURED,
    healthProfile: {
      nutrition: {
        customSupplements: LEGACY_STRUCTURED,
        supplements: ["Vitamin D3"],
      },
    },
  });
  assert.deepEqual(out, STRUCTURED);
});

test("empty userSupplements list survives (user-emptied stack)", () => {
  const out = migrateUserSupplements({
    userSupplements: [],
    healthProfile: {
      nutrition: {
        customSupplements: LEGACY_STRUCTURED,
        supplements: ["Vitamin D3", "Omega-3"],
      },
    },
  });
  assert.deepEqual(out, []);
});

test("present-but-null userSupplements clears to empty list", () => {
  const out = migrateUserSupplements({
    userSupplements: null,
    healthProfile: { nutrition: { supplements: ["Magnesium"] } },
  });
  assert.deepEqual(out, []);
});

// ── Legacy migration (key absent) ────────────────────────────────────────────

test("legacy free-text supplements migrate to structured entries", () => {
  const out = migrateUserSupplements({
    healthProfile: { nutrition: { supplements: ["Vitamin D3", "Omega-3"] } },
  });
  assert.ok(out);
  assert.equal(out.length, 2);
  assert.deepEqual(
    out.map((s) => s.name),
    ["Vitamin D3", "Omega-3"],
  );
  // Neutral default dose from migrateSupplementStrings.
  for (const s of out) {
    assert.equal(s.targetAmount, 1);
    assert.equal(s.unit, "Kapsel");
    assert.ok(s.id.startsWith("migrated-supp-"));
  }
});

test("legacy migration is deterministic (same input → identical entries)", () => {
  const src = {
    healthProfile: { nutrition: { supplements: ["Vitamin D3", "Omega-3"] } },
  };
  assert.deepEqual(migrateUserSupplements(src), migrateUserSupplements(src));
});

test("structured customSupplements take precedence over free-text names", () => {
  const out = migrateUserSupplements({
    healthProfile: {
      nutrition: {
        customSupplements: LEGACY_STRUCTURED,
        supplements: ["Vitamin D3"],
      },
    },
  });
  assert.deepEqual(out, LEGACY_STRUCTURED);
});

test("free-text names are trimmed and empties dropped", () => {
  const out = migrateUserSupplements({
    healthProfile: {
      nutrition: { supplements: ["  Magnesium  ", "", "   "] },
    },
  });
  assert.ok(out);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, "Magnesium");
});

// ── Nothing to migrate → leave state untouched ───────────────────────────────

test("returns undefined when key absent and no legacy data", () => {
  assert.equal(migrateUserSupplements({}), undefined);
  assert.equal(migrateUserSupplements({ healthProfile: null }), undefined);
  assert.equal(
    migrateUserSupplements({ healthProfile: { nutrition: null } }),
    undefined,
  );
  assert.equal(
    migrateUserSupplements({ healthProfile: { nutrition: {} } }),
    undefined,
  );
  assert.equal(
    migrateUserSupplements({
      healthProfile: { nutrition: { supplements: [] } },
    }),
    undefined,
  );
  assert.equal(
    migrateUserSupplements({
      healthProfile: { nutrition: { supplements: ["  ", ""] } },
    }),
    undefined,
  );
});

test("empty structured customSupplements keeps state untouched (no free-text fallback)", () => {
  // customSupplements: [] is "present but empty" — nullish coalescing keeps it,
  // so nothing migrates and state stays untouched. Documented behavior.
  const out = migrateUserSupplements({
    healthProfile: {
      nutrition: { customSupplements: [], supplements: ["Vitamin D3"] },
    },
  });
  assert.equal(out, undefined);
});
