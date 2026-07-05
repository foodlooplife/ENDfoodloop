/**
 * Regression tests for the breathwork player close flow (Task: aborted
 * sessions must never be tracked).
 *
 * The X button in app/breathwork.tsx offers three paths during a running
 * session: Fortsetzen (resume), Abbrechen (no tracking, router.back) and
 * Abschließen (partial cycles → done stage → completeProtocol on save).
 * These tests drive the same pure logic the screen uses and assert:
 *  - "Abbrechen" never calls completeProtocol and creates no history entry
 *  - "Abschließen" keeps the actually completed rounds and saving tracks
 *    exactly once
 *  - X in setup/done closes directly without a confirmation dialog
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CLOSE_DIALOG_BUTTONS,
  applyCloseAction,
  breathworkCompletionPayload,
  claimSave,
  closeDialogCopy,
  doneSummary,
  feelingFromFeedback,
  minutesFromCycles,
  protocolEffectText,
  shouldConfirmClose,
  type BreathCloseAction,
  type BreathStage,
} from "./breathworkSession";
import { BREATHWORK_PATTERNS } from "./pillarEngines";
import type { PillarProtocolCompletion } from "./types";

type CompletionInput = Omit<PillarProtocolCompletion, "id" | "at" | "date">;

/**
 * Minimal harness mirroring the wiring in app/breathwork.tsx: same state
 * shape, same helpers, spies instead of React state/router/context.
 */
function makeHarness(opts: { stage: BreathStage; cycle: number }) {
  const state = {
    stage: opts.stage,
    running: opts.stage === "running",
    cycle: opts.cycle,
    savedRef: { current: false },
  };
  const history: CompletionInput[] = [];
  const calls = { back: 0, completeProtocol: 0, dialogShown: 0 };

  const completeProtocol = (c: CompletionInput) => {
    calls.completeProtocol += 1;
    history.push(c);
  };
  const finishEarly = () => {
    state.running = false;
    state.stage = "done";
  };

  /** Mirrors onClosePress; returns the dialog buttons when one is shown. */
  const pressClose = () => {
    if (!shouldConfirmClose(state.stage)) {
      calls.back += 1;
      return null;
    }
    state.running = false;
    calls.dialogShown += 1;
    return CLOSE_DIALOG_BUTTONS.map((b) => ({
      text: b.text,
      press: () =>
        applyCloseAction(b.action, {
          resume: () => {
            state.running = true;
          },
          back: () => {
            calls.back += 1;
          },
          finishEarly,
        }),
    }));
  };

  /** Mirrors save(): tracks at most once, then leaves the screen. */
  const pressSave = (patternId: "box" | "478") => {
    if (!claimSave(state.savedRef)) return;
    completeProtocol(breathworkCompletionPayload(patternId, BREATHWORK_PATTERNS[patternId]));
    calls.back += 1;
  };

  return { state, history, calls, pressClose, pressSave };
}

function pressButton(
  buttons: ReturnType<ReturnType<typeof makeHarness>["pressClose"]>,
  text: string,
) {
  assert.ok(buttons, "expected a confirmation dialog");
  const btn = buttons.find((b) => b.text === text);
  assert.ok(btn, `dialog button "${text}" missing`);
  btn.press();
}

test("X während running → Abbrechen: kein completeProtocol, kein History-Eintrag, direkt zurück", () => {
  const h = makeHarness({ stage: "running", cycle: 3 });

  const buttons = h.pressClose();
  assert.equal(h.calls.dialogShown, 1);
  assert.equal(h.state.running, false, "session pauses while the user decides");

  pressButton(buttons, "Abbrechen");

  assert.equal(h.calls.completeProtocol, 0, "cancel must never track");
  assert.equal(h.history.length, 0, "no Mind history entry after cancel");
  assert.equal(h.calls.back, 1, "cancel leaves the screen");
  assert.notEqual(h.state.stage, "done", "cancel must not enter the done stage");
});

test("X während running → Fortsetzen: Session läuft weiter, nichts getrackt", () => {
  const h = makeHarness({ stage: "running", cycle: 2 });

  pressButton(h.pressClose(), "Fortsetzen");

  assert.equal(h.state.running, true);
  assert.equal(h.state.stage, "running");
  assert.equal(h.calls.completeProtocol, 0);
  assert.equal(h.calls.back, 0);
});

test("X während running → Abschließen: done-Stage zeigt Teil-Runden, Speichern trackt genau einmal", () => {
  const h = makeHarness({ stage: "running", cycle: 4 });

  pressButton(h.pressClose(), "Abschließen");

  assert.equal(h.state.stage, "done");
  assert.equal(h.state.running, false);
  assert.equal(h.state.cycle, 4, "partial rounds are preserved, not inflated");
  assert.equal(h.calls.completeProtocol, 0, "finishing alone does not track yet");

  // Done-stage copy reflects the actually completed partial rounds.
  const summary = doneSummary(h.state.cycle, BREATHWORK_PATTERNS.box);
  assert.ok(summary.startsWith("4 Runden Box Breathing"), summary);
  assert.ok(
    summary.includes(`ca. ${minutesFromCycles(4, BREATHWORK_PATTERNS.box.cycleSeconds)} Min`),
    summary,
  );

  // Saving tracks exactly once — even on a double-tap.
  h.pressSave("box");
  h.pressSave("box");
  assert.equal(h.calls.completeProtocol, 1, "double-tap must not double-track");
  assert.equal(h.history.length, 1);
  assert.deepEqual(h.history[0], {
    protocolId: "breath-box",
    pillar: "mind",
    title: "Box Breathing · 4 · 4 · 4 · 4",
    effect: { breathworkDone: true },
  });
});

test("X in setup und done schließt ohne Dialog", () => {
  for (const stage of ["setup", "done"] as const) {
    const h = makeHarness({ stage, cycle: stage === "done" ? 2 : 0 });
    const buttons = h.pressClose();
    assert.equal(buttons, null, `${stage}: no confirmation dialog`);
    assert.equal(h.calls.dialogShown, 0);
    assert.equal(h.calls.back, 1, `${stage}: closes directly`);
    assert.equal(h.calls.completeProtocol, 0);
  }
});

test("Dialog-Copy und Buttons: destruktives Abbrechen, alle drei Wege vorhanden", () => {
  assert.deepEqual(closeDialogCopy(1), {
    title: "Session beenden?",
    message: "Du hast 1 Runde abgeschlossen.",
  });
  assert.deepEqual(closeDialogCopy(5), {
    title: "Session beenden?",
    message: "Du hast 5 Runden abgeschlossen.",
  });

  const actions = CLOSE_DIALOG_BUTTONS.map((b) => b.action);
  assert.deepEqual(actions, ["resume", "cancel", "finish"] satisfies BreathCloseAction[]);
  const cancelBtn = CLOSE_DIALOG_BUTTONS.find((b) => b.action === "cancel");
  assert.equal(cancelBtn?.style, "destructive");
  assert.equal(CLOSE_DIALOG_BUTTONS.find((b) => b.action === "resume")?.style, "cancel");
});

test("applyCloseAction routet jede Aktion auf genau einen Effekt", () => {
  for (const action of ["resume", "cancel", "finish"] as const) {
    const calls = { resume: 0, back: 0, finishEarly: 0 };
    applyCloseAction(action, {
      resume: () => calls.resume++,
      back: () => calls.back++,
      finishEarly: () => calls.finishEarly++,
    });
    const total = calls.resume + calls.back + calls.finishEarly;
    assert.equal(total, 1, `${action} triggers exactly one effect`);
    assert.equal(calls.back === 1, action === "cancel");
    assert.equal(calls.finishEarly === 1, action === "finish");
    assert.equal(calls.resume === 1, action === "resume");
  }
});

test("feelingFromFeedback: 2→ruhiger, 1→ruhiger, 0→gleich, -1→unruhiger, keine Auswahl→undefined", () => {
  assert.equal(feelingFromFeedback(2), "ruhiger");
  // "Etwas ruhiger" (1) is directionally calmer → maps to "ruhiger".
  assert.equal(feelingFromFeedback(1), "ruhiger");
  assert.equal(feelingFromFeedback(0), "gleich");
  // Honest negative feedback stays honest — persisted as "unruhiger".
  assert.equal(feelingFromFeedback(-1), "unruhiger");
  assert.equal(feelingFromFeedback(null), undefined);
});

test("breathworkCompletionPayload: feeling wird persistiert, ohne Auswahl bleibt es weg", () => {
  const withFeeling = breathworkCompletionPayload(
    "box",
    BREATHWORK_PATTERNS.box,
    feelingFromFeedback(2),
  );
  assert.equal(withFeeling.feeling, "ruhiger");
  assert.deepEqual(withFeeling.effect, { breathworkDone: true });

  const same = breathworkCompletionPayload("478", BREATHWORK_PATTERNS["478"], feelingFromFeedback(0));
  assert.equal(same.feeling, "gleich");

  const worse = breathworkCompletionPayload(
    "box",
    BREATHWORK_PATTERNS.box,
    feelingFromFeedback(-1),
  );
  assert.equal(worse.feeling, "unruhiger");

  const none = breathworkCompletionPayload(
    "box",
    BREATHWORK_PATTERNS.box,
    feelingFromFeedback(null),
  );
  assert.equal(none.feeling, undefined);
  assert.ok(!("feeling" in none), "no selection → feeling key absent");
});

test("minutesFromCycles: mindestens 1 Minute, sonst gerundet", () => {
  assert.equal(minutesFromCycles(0, 16), 1);
  assert.equal(minutesFromCycles(1, 16), 1);
  assert.equal(minutesFromCycles(8, 16), 2);
  assert.equal(minutesFromCycles(4, 19), 1);
});

test("protocolEffectText: benennt den konkreten Effekt statt nur generisch die Säule", () => {
  assert.equal(
    protocolEffectText({ pillar: "mind", effect: { breathworkDone: true } }),
    "Stärkt deine Atem-Routine und deinen Mind-Score heute.",
  );
  assert.equal(
    protocolEffectText({ pillar: "move", effect: { trainingLoad: 18, activeMinutes: 20 } }),
    "Erhöht deine Trainingslast und stärkt deinen Move-Score heute.",
    "mehrere Effekte: der spezifischste gewinnt",
  );
  assert.equal(
    protocolEffectText({ pillar: "fuel", effect: { protein: 25 } }),
    "Deckt deinen Proteinbedarf und stärkt deinen Fuel-Score heute.",
  );
  assert.equal(
    protocolEffectText({ pillar: "recover", effect: {} }),
    "Zählt zu deinem Recover-Score heute.",
    "kein bekannter Effekt-Key → generischer Säulen-Fallback",
  );
  assert.equal(
    protocolEffectText({ pillar: "recover", effect: { breathworkDone: false } }),
    "Zählt zu deinem Recover-Score heute.",
    "breathworkDone: false ist kein aktiver Effekt → generischer Fallback, nicht die Atem-Aussage",
  );
  assert.equal(
    protocolEffectText({ pillar: "move", effect: { steps: 0, activeMinutes: 10 } }),
    "Zählt zu deinen aktiven Minuten und stärkt deinen Move-Score heute.",
    "numerische 0 zählt nicht als aktiver Effekt, ein anderer positiver Effekt wird gewählt",
  );
});

test("doneSummary nennt den Effekt konsistent zu protocolEffectText (nicht nur generisch 'Mind-Score')", () => {
  const summary = doneSummary(4, BREATHWORK_PATTERNS.box);
  assert.ok(
    summary.endsWith(protocolEffectText({ pillar: "mind", effect: { breathworkDone: true } })),
    summary,
  );
});
