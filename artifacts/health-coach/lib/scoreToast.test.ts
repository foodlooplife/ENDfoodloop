import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ScoreToastController,
  SCORE_TOAST_DEBOUNCE_MS,
} from "@/lib/scoreToast";

// A tiny deterministic fake clock so debounce behaviour is testable without
// real timers. `advance(ms)` fires every scheduled callback whose deadline has
// elapsed, mirroring how setTimeout/clearTimeout interleave.
function makeClock() {
  let now = 0;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimer(fn: () => void, ms: number) {
      const id = ++seq;
      pending.set(id, { at: now + ms, fn });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer(handle: ReturnType<typeof setTimeout>) {
      pending.delete(handle as unknown as number);
    },
    advance(ms: number) {
      now += ms;
      for (const [id, entry] of [...pending.entries()]) {
        if (entry.at <= now) {
          pending.delete(id);
          entry.fn();
        }
      }
    },
    get pendingCount() {
      return pending.size;
    },
  };
}

function makeController() {
  const clock = makeClock();
  const emitted: number[] = [];
  const controller = new ScoreToastController({
    emit: ({ total }) => emitted.push(total),
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  return { clock, emitted, controller };
}

test("skips the first settled score after hydration (no cold-start toast)", () => {
  const { clock, emitted, controller } = makeController();

  // First value after hydration is recorded silently.
  controller.push(true, 72);
  clock.advance(SCORE_TOAST_DEBOUNCE_MS * 2);

  assert.equal(emitted.length, 0);
  assert.equal(clock.pendingCount, 0);
});

test("ignores pushes received before hydration completes", () => {
  const { clock, emitted, controller } = makeController();

  controller.push(false, 50);
  controller.push(false, 99);
  clock.advance(SCORE_TOAST_DEBOUNCE_MS * 2);

  // Still nothing seen, so the first *hydrated* value is the silent baseline.
  controller.push(true, 60);
  clock.advance(SCORE_TOAST_DEBOUNCE_MS * 2);

  assert.equal(emitted.length, 0);
});

test("rapid successive changes debounce into a single toast", () => {
  const { clock, emitted, controller } = makeController();

  controller.push(true, 70); // baseline (silent)

  // A burst of micro-recomputes arriving faster than the debounce window.
  controller.push(true, 71);
  clock.advance(50);
  controller.push(true, 73);
  clock.advance(50);
  controller.push(true, 74);
  clock.advance(50);
  controller.push(true, 76);

  // Nothing has fired yet (window never elapsed between changes).
  assert.equal(emitted.length, 0);
  assert.equal(clock.pendingCount, 1);

  // Let the debounce window pass after the last change.
  clock.advance(SCORE_TOAST_DEBOUNCE_MS);

  // Exactly one toast, carrying the latest settled value.
  assert.deepEqual(emitted, [76]);
});

test("an identical (unchanged) score produces no toast", () => {
  const { clock, emitted, controller } = makeController();

  controller.push(true, 80); // baseline (silent)
  controller.push(true, 80); // no change
  clock.advance(SCORE_TOAST_DEBOUNCE_MS * 2);

  assert.equal(emitted.length, 0);
  assert.equal(clock.pendingCount, 0);
});

test("distinct changes spaced apart each emit their own toast", () => {
  const { clock, emitted, controller } = makeController();

  controller.push(true, 60); // baseline (silent)

  controller.push(true, 65);
  clock.advance(SCORE_TOAST_DEBOUNCE_MS);
  assert.deepEqual(emitted, [65]);

  controller.push(true, 68);
  clock.advance(SCORE_TOAST_DEBOUNCE_MS);
  assert.deepEqual(emitted, [65, 68]);
});

test("cancel() drops a pending toast (effect cleanup / unmount)", () => {
  const { clock, emitted, controller } = makeController();

  controller.push(true, 90); // baseline (silent)
  controller.push(true, 95); // arms a debounced toast
  assert.equal(clock.pendingCount, 1);

  controller.cancel();
  clock.advance(SCORE_TOAST_DEBOUNCE_MS * 2);

  assert.equal(emitted.length, 0);
  assert.equal(clock.pendingCount, 0);
});
