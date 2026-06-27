// FoodLoop AI Coach — context builder + safety layer + deterministic
// response generator. The Coach explains the algorithmic score; it never
// invents metrics or changes the score. A real LLM can be layered on top
// via the api-server, but this local generator always works offline.

import { categoryLabelDE } from "./scoreEngine";
import { PartnerLocation, ScoreResult, UserProfile } from "./types";

export interface CoachContext {
  userProfile: {
    displayName: string;
    primaryGoal: string;
    trainingLevel: string;
  };
  today: { date: string; biologicalScore: number; category: string; confidence: number };
  pillars: { recover: number; move: number; fuel: number; mind: number };
  drivers: { title: string; explanation: string; direction: string; action?: string }[];
  allowedActions: string[];
  restrictions: string[];
}

export function buildCoachContext(
  score: ScoreResult,
  profile: UserProfile,
): CoachContext {
  const recoverLow = score.pillars.recover.score < 60;
  return {
    userProfile: {
      displayName: profile.displayName,
      primaryGoal: profile.primaryGoal,
      trainingLevel: profile.trainingLevel,
    },
    today: {
      date: score.date,
      biologicalScore: score.total,
      category: score.category,
      confidence: score.confidence,
    },
    pillars: {
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    },
    drivers: score.drivers.slice(0, 4).map((d) => ({
      title: d.title,
      explanation: d.explanation,
      direction: d.direction,
      action: d.recommendedAction,
    })),
    allowedActions: recoverLow
      ? ["Mobility", "Zone 2", "Atemprotokoll", "Frühes Abendessen"]
      : ["Geplantes Training", "Mobility", "Post-Workout Fuel"],
    restrictions: recoverLow ? ["Kein HIIT", "Kein spätes Koffein"] : [],
  };
}

// ---------- safety layer ----------
const RED_FLAGS = [
  "suizid",
  "selbstverletzung",
  "umbringen",
  "nicht mehr leben",
  "brustschmerz",
  "atemnot",
  "ohnmacht",
  "kollaps",
  "bewusstlos",
  "notfall",
];
const MEDICAL_FLAGS = ["diagnose", "medikament", "dosierung", "schwanger", "tumor", "depression"];

export function checkSafety(input: string): "red" | "medical" | "ok" {
  const t = input.toLowerCase();
  if (RED_FLAGS.some((f) => t.includes(f))) return "red";
  if (MEDICAL_FLAGS.some((f) => t.includes(f))) return "medical";
  return "ok";
}

export const RED_FLAG_RESPONSE =
  "Das klingt nach einem Thema, das eine medizinische oder psychologische Fachperson beurteilen sollte. FoodLoop kann hier keine Diagnose stellen. Wenn du akute Beschwerden, starke Schmerzen, Brustschmerz, Atemnot, Ohnmacht oder Suizidgedanken hast, kontaktiere bitte sofort den Notruf (112) oder eine geeignete Fachstelle.";

export const MEDICAL_RESPONSE =
  "Dazu kann ich keine medizinische Auskunft oder Diagnose geben. Ich unterstütze dich bei Lifestyle, Training, Recovery und Ernährung rund um deinen Biological Score. Für medizinische Fragen wende dich bitte an eine Fachperson.";

// ---------- daily summary (structured) ----------
export function dailySummary(score: ScoreResult): string {
  const cat = categoryLabelDE(score.category).toLowerCase();
  const limiting = score.drivers.find((d) => d.direction === "negative");
  const lines: string[] = [];
  lines.push(
    `Dein Score liegt heute bei ${score.total}/100 (${cat}).` +
      (limiting ? ` Der limitierende Faktor ist ${pillarName(limiting.pillar)}: ${limiting.explanation}` : ""),
  );
  return lines.join(" ");
}

function pillarName(p: string) {
  return { recover: "Recover", move: "Move", fuel: "Fuel", mind: "Mind" }[p] ?? p;
}

// ---------- response generator ----------
const SUGGESTED_QUESTIONS = [
  "Was ist heute mein wichtigster Hebel?",
  "Soll ich heute intensiv trainieren?",
  "Was esse ich nach dem Training?",
  "Warum ist mein Recovery niedrig?",
];

export function suggestedQuestions(): string[] {
  return SUGGESTED_QUESTIONS;
}

export function generateCoachReply(
  question: string,
  score: ScoreResult,
  partners: PartnerLocation[],
): string {
  const safety = checkSafety(question);
  if (safety === "red") return RED_FLAG_RESPONSE;
  if (safety === "medical") return MEDICAL_RESPONSE;

  const q = question.toLowerCase();
  const recover = score.pillars.recover.score;
  const recoverLow = recover < 60;
  const topNeg = score.drivers.find((d) => d.direction === "negative");
  const match = partners.find((p) => p.matchToday && p.pillar === "recover");

  // Intent: training
  if (q.includes("trainier") || q.includes("intensiv") || q.includes("workout")) {
    if (recoverLow) {
      return [
        `Dein Score liegt bei ${score.total}/100, Recover ist mit ${recover} der limitierende Faktor.`,
        "",
        "Heute sinnvoll:",
        "1. Ersetze HIIT durch 25–35 Min Zone 2 oder Mobility.",
        "2. Halte die Intensität bewusst niedrig.",
        "3. Plane abends ein 8-Minuten-Atemprotokoll.",
        "",
        "Heute vermeiden: maximale Intensität und spätes Koffein.",
        match ? `Passende Action: Eine Mobility-Class bei ${match.name} um ${match.slots[0]} wäre heute sinnvoller als ein hartes Workout.` : "",
      ]
        .filter(Boolean)
        .join("\n");
    }
    return [
      `Dein Score liegt bei ${score.total}/100 — gute Bereitschaft.`,
      "",
      "Heute sinnvoll:",
      "1. Geplantes Training freigeben.",
      "2. Sauberes Warmup + Mobility.",
      "3. Post-Workout Protein einplanen.",
      "",
      "Heute vermeiden: zu schnelle Volumensteigerung.",
    ].join("\n");
  }

  // Intent: nutrition after training
  if (q.includes("essen") || q.includes("ernähr") || q.includes("protein") || q.includes("mahlzeit")) {
    return [
      "Nach dem Training:",
      "1. 30–40 g Protein innerhalb von ~2 Stunden.",
      "2. Kohlenhydrate passend zur Belastung ergänzen.",
      "3. Hydration mit Elektrolyten auffüllen.",
      "",
      "Über den Tag: Protein auf 3–4 Mahlzeiten verteilen und das Abendessen 2–3 h vor dem Schlafen planen.",
    ].join("\n");
  }

  // Intent: why recovery low
  if (q.includes("recover") || q.includes("erholung") || q.includes("warum")) {
    return [
      `Recover liegt bei ${recover}/100.`,
      topNeg ? `Hauptgrund: ${topNeg.explanation}` : "",
      "",
      "Heute sinnvoll:",
      "1. Belastung niedrig halten (Mobility/Zone 2).",
      "2. Frühes, leichtes Abendessen.",
      "3. Atem-/Schlafroutine priorisieren.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  // Intent: most important lever / default
  return [
    dailySummary(score),
    "",
    "Heute sinnvoll:",
    ...score.drivers
      .filter((d) => d.direction === "negative" && d.recommendedAction)
      .slice(0, 3)
      .map((d, i) => `${i + 1}. ${d.recommendedAction}`),
    "",
    recoverLow ? "Heute vermeiden: maximale Intensität und spätes schweres Essen." : "Heute vermeiden: unnötige Volumensteigerung.",
  ].join("\n");
}
