// Pure (platform-free) logic for the "Score neu berechnet" confirmation toast.
//
// Kept separate from context/FoodLoopContext.tsx so the suppression + debounce
// behaviour can be unit-tested without pulling in react-native (which esbuild/tsx
// cannot transform). The context owns the React wiring (refs + effect); this
// module owns the decision of *whether* and *when* a toast fires.
//
// The rules this guards against regressions for:
//  - The very first settled score after hydration is recorded silently (no toast
//    on a cold start, otherwise every launch would spam one).
//  - An identical follow-up score (no actual change) produces no toast.
//  - Rapid successive genuine changes collapse (debounce) into a SINGLE toast,
//    so a burst of micro-recomputes feels calm, not noisy.

/** Default quiet-down window (ms) before a settled score is acknowledged. */
export const SCORE_TOAST_DEBOUNCE_MS = 420;

/** Payload handed to the host when a toast should actually be shown. */
export interface ScoreToastPayload {
  total: number;
}

type TimerHandle = ReturnType<typeof setTimeout>;

export interface ScoreToastControllerDeps {
  /** Called once per debounced acknowledgement with the settled score. */
  emit: (payload: ScoreToastPayload) => void;
  /** Injectable for tests; defaults to the global timer. */
  setTimer?: (fn: () => void, ms: number) => TimerHandle;
  /** Injectable for tests; defaults to the global timer. */
  clearTimer?: (handle: TimerHandle) => void;
  /** Override the debounce window (defaults to {@link SCORE_TOAST_DEBOUNCE_MS}). */
  debounceMs?: number;
}

/**
 * Stateful (but platform-free) controller for the score-confirmation toast.
 *
 * Construct once and feed every settled score via {@link push}. It tracks the
 * previously seen total internally so the first-after-hydration value is skipped
 * and unchanged values are ignored; genuine changes (re)arm a single debounced
 * toast via the injected timer.
 */
export class ScoreToastController {
  private prevScore: number | null = null;
  private timer: TimerHandle | null = null;
  private readonly emit: (payload: ScoreToastPayload) => void;
  private readonly setTimer: (fn: () => void, ms: number) => TimerHandle;
  private readonly clearTimer: (handle: TimerHandle) => void;
  private readonly debounceMs: number;

  constructor(deps: ScoreToastControllerDeps) {
    this.emit = deps.emit;
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((handle) => clearTimeout(handle));
    this.debounceMs = deps.debounceMs ?? SCORE_TOAST_DEBOUNCE_MS;
  }

  /**
   * Feed a freshly settled score total.
   *
   * - No-op until `hydrated` is true (state is still loading from storage).
   * - The first value after hydration is recorded silently (skip).
   * - An identical follow-up value is ignored (no change → no toast).
   * - A genuine change cancels any pending toast and arms a new debounced one,
   *   so a rapid burst of changes results in exactly one acknowledgement.
   */
  push(hydrated: boolean, total: number): void {
    if (!hydrated) return;
    if (this.prevScore === null) {
      this.prevScore = total;
      return;
    }
    if (this.prevScore === total) return;
    this.prevScore = total;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.emit({ total });
    }, this.debounceMs);
  }

  /** Cancel any pending toast (effect cleanup / unmount). */
  cancel(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }
}
