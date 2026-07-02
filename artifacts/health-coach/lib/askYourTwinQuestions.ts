// FoodLoop — pure quick-question composition for the "Frag Loopy" card.
//
// Extracted from components/twin/AskYourTwinCard.tsx so the chip list can be
// regression-tested without rendering React Native (tsx/esbuild cannot
// transform RN imports). The component imports buildQuickQuestions from here —
// keep this the single source of truth for the chip composition.

import type { PillarKey } from "@/lib/types";

export const QUICK_QUESTION_CAP = 7;

export const IMPROVE_NOW_QUESTION = "Wie kann ich meinen Score jetzt verbessern?";

// Loopy-specific learning questions always included
export const LOOPY_Q = [
  "Was hast du über mich gelernt?",
  "Wie genau ist mein Twin?",
  "Was fehlt noch?",
  "Warum ist die Empfehlung heute besser?",
];

export const BASE_Q = [
  "Warum ist mein Score so?",
  "Was sollte ich heute tun?",
  "Was sollte ich heute vermeiden?",
  "Wie verbessere ich morgen meinen Score?",
];

export const PILLAR_Q: Record<PillarKey, string[]> = {
  recover: [
    IMPROVE_NOW_QUESTION,
    "Sollte ich heute trainieren?",
    "Erkläre meine Erholung",
  ],
  move: [
    IMPROVE_NOW_QUESTION,
    "Wie ist meine Belastung?",
    "Kann ich heute intensiv trainieren?",
  ],
  fuel: [
    IMPROVE_NOW_QUESTION,
    "Was sollte ich heute essen?",
    "Erkläre meinen Fuel-Score",
  ],
  mind: [
    IMPROVE_NOW_QUESTION,
    "Wie ist mein Stresslevel?",
    "Wie verbessere ich meinen Schlaf?",
  ],
};

// Blend: 2 Loopy-specific questions + base + pillar-specific, deduplicated,
// max QUICK_QUESTION_CAP. Every pillar leads with the "jetzt"-question, which
// supersedes the generic "morgen"-base question so all pillar chips fit
// within the cap.
export function buildQuickQuestions(limitingPillar: PillarKey): string[] {
  const baseQ = BASE_Q.filter(
    (q) => q !== "Wie verbessere ich morgen meinen Score?",
  );
  return [
    ...LOOPY_Q.slice(0, 2),
    ...baseQ,
    ...PILLAR_Q[limitingPillar],
    ...LOOPY_Q.slice(2),
  ]
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, QUICK_QUESTION_CAP);
}
