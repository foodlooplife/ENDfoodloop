// Pure-function tests for the Coach LLM context rendering — specifically that
// the deterministic `improveNow` briefing (limiting pillar, weakest metric,
// actions) is embedded verbatim into the model context so the LLM names the
// same lever as the deterministic offline Coach.

import { describe, it, expect } from "vitest";
import { buildContextMessage, buildMessages, type CoachContext } from "./llm";

function baseCtx(): CoachContext {
  return {
    score: { total: 62, category: "Balanced", confidence: 0.8 },
    pillars: { recover: 70, move: 70, fuel: 45, mind: 70 },
  };
}

describe("buildContextMessage — improveNow briefing", () => {
  it("renders limiting pillar, weakest metric and actions verbatim", () => {
    const ctx: CoachContext = {
      ...baseCtx(),
      improveNow: {
        pillar: "fuel",
        pillarLabel: "Fuel",
        pillarScore: 45,
        weakestMetric: {
          key: "hydration",
          label: "Hydration",
          score: 22,
          explanation: "Nur 0,8 L von 2,5 L getrunken.",
        },
        actions: [
          "Trink jetzt 500 ml Wasser — das ist der schnellste Hebel für deinen Fuel-Score.",
          "Stell dir eine gefüllte Flasche sichtbar hin.",
        ],
      },
    };

    const msg = buildContextMessage(ctx);
    expect(msg).toContain("Limitierende Säule (deterministisch berechnet): Fuel (45/100).");
    expect(msg).toContain("Hydration (22/100)");
    expect(msg).toContain("Nur 0,8 L von 2,5 L getrunken.");
    expect(msg).toContain("1. Trink jetzt 500 ml Wasser");
    expect(msg).toContain("2. Stell dir eine gefüllte Flasche sichtbar hin.");
    expect(msg).toContain("erfinde keinen anderen Hebel und keine anderen Zahlen");
  });

  it("handles a missing weakest metric (no data yet)", () => {
    const ctx: CoachContext = {
      ...baseCtx(),
      improveNow: {
        pillar: "mind",
        pillarLabel: "Mind",
        pillarScore: 45,
        weakestMetric: null,
        actions: ["Mach jetzt deinen Check-in (Stimmung, Stress)."],
      },
    };

    const msg = buildContextMessage(ctx);
    expect(msg).toContain("Limitierende Säule (deterministisch berechnet): Mind (45/100).");
    expect(msg).toContain("Schwächste Metrik dieser Säule: noch keine Daten vorhanden.");
    expect(msg).toContain("1. Mach jetzt deinen Check-in (Stimmung, Stress).");
  });

  it("omits the briefing entirely when improveNow is absent", () => {
    const msg = buildContextMessage(baseCtx());
    expect(msg).not.toContain("Limitierende Säule");
    expect(msg).not.toContain("Sofort umsetzbare Maßnahmen");
  });
});

describe("buildMessages — improveNow reaches the model context", () => {
  it("embeds the briefing in the context user message", () => {
    const ctx: CoachContext = {
      ...baseCtx(),
      improveNow: {
        pillar: "recover",
        pillarLabel: "Recover",
        pillarScore: 45,
        weakestMetric: {
          key: "sleep_duration",
          label: "Schlafdauer",
          score: 25,
          explanation: "Im Schnitt 5,4 h Schlaf.",
        },
        actions: ["Lege deine Schlafenszeit heute 45–60 Minuten nach vorn."],
      },
    };

    const messages = buildMessages("message", ctx, "Wie kann ich meinen Score jetzt verbessern?");
    const contextMsg = messages.find(
      (m) => m.role === "user" && m.content.startsWith("Kontext (pseudonymisiert):"),
    );
    expect(contextMsg).toBeDefined();
    expect(contextMsg!.content).toContain("Schlafdauer (25/100)");
    expect(contextMsg!.content).toContain("Lege deine Schlafenszeit heute 45–60 Minuten nach vorn.");
  });
});
