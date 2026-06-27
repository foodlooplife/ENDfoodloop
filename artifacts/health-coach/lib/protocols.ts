// FoodLoop pillar protocols — deterministic, score-aware daily playbooks.
// Each protocol is derived purely from the engine's score state + today's raw
// metrics. The Coach may reference these; it never changes the score.

import { DayMetrics, PillarKey, ScoreResult } from "./types";

export interface PillarProtocol {
  /** Short headline naming today's intent for the pillar. */
  headline: string;
  /** One-line framing of why this protocol applies today. */
  rationale: string;
  /** Ordered, concrete steps. */
  steps: string[];
  /** What to avoid today (optional). */
  avoid?: string;
  /** Primary call-to-action label + route. */
  cta: { label: string; href: string };
}

function band(score: number): "low" | "mid" | "high" {
  if (score < 55) return "low";
  if (score < 75) return "mid";
  return "high";
}

export function pillarProtocol(
  pk: PillarKey,
  score: ScoreResult,
  today: DayMetrics,
): PillarProtocol {
  const s = score.pillars[pk].score;
  const b = band(s);

  if (pk === "recover") {
    if (b === "low") {
      return {
        headline: "Recovery-Reset",
        rationale:
          "Deine Erholung ist heute der limitierende Faktor — Priorität ist Beruhigung, nicht Leistung.",
        steps: [
          "Intensität bewusst niedrig halten: maximal Zone 2 oder Mobility.",
          "Tageslicht in der ersten Stunde nach dem Aufstehen.",
          "Letzte Mahlzeit 2–3 h vor dem Schlafen, leicht und proteinbetont.",
          "8-Minuten-Atemprotokoll (4-7-8) ca. 30 Min vor dem Schlafen.",
          "Schlafenszeit heute 30 Min früher ansetzen.",
        ],
        avoid: "Kein HIIT, kein spätes Koffein, keine Bildschirme im Bett.",
        cta: { label: "Atemprotokoll im Check-in", href: "/checkin" },
      };
    }
    if (b === "mid") {
      return {
        headline: "Erholung stabilisieren",
        rationale: "Solide Basis — heute geht es um Konsistenz, nicht um Extreme.",
        steps: [
          "Feste Schlaf- und Aufstehzeit halten (±20 Min).",
          "Moderate Belastung ist ok, Intensität nach Gefühl steuern.",
          "Koffein nur bis zum frühen Nachmittag.",
          "Kurze Wind-down-Routine am Abend einplanen.",
        ],
        cta: { label: "Schlafphasen ansehen", href: "/pillar/recover" },
      };
    }
    return {
      headline: "Erholung im grünen Bereich",
      rationale: "Dein Körper ist aufnahmefähig — du kannst heute investieren.",
      steps: [
        "Geplante Belastung freigeben, Qualität vor Volumen.",
        "Schlafroutine beibehalten, nicht aus Übermut verkürzen.",
        "Auf Hydration und Protein achten, um die Erholung zu sichern.",
      ],
      cta: { label: "Trainingsempfehlung (Move)", href: "/pillar/move" },
    };
  }

  if (pk === "move") {
    const recoverLow = score.pillars.recover.score < 60;
    if (recoverLow || b === "low") {
      return {
        headline: "Deload heute",
        rationale: recoverLow
          ? "Deine Recovery ist limitiert — die Trainingsempfehlung passt sich an."
          : "Belastung und Fitnessbasis sind aus dem Gleichgewicht.",
        steps: [
          "Hartes Training durch 25–35 Min Zone 2 ersetzen.",
          "10–15 Min Mobility für die Hauptbelastungszonen.",
          "Volumen diese Woche nicht steigern.",
          "Bewegung in den Alltag bringen (Schritte statt Sitzen).",
        ],
        avoid: "Keine maximale Intensität, keine neuen Volumenrekorde.",
        cta: { label: "Mobility-Slot finden", href: "/discover" },
      };
    }
    if (b === "mid") {
      return {
        headline: "Gezielt belasten",
        rationale: "Gute Bereitschaft — klare Einheit mit sauberer Technik.",
        steps: [
          "Warmup + Mobility vor der Hauptbelastung.",
          "Eine klare Zielzone wählen (Kraft ODER Ausdauer).",
          "Belastung im Verhältnis 0,8–1,3 zur Basis halten.",
          "Post-Workout Protein einplanen.",
        ],
        cta: { label: "Belastungskurve ansehen", href: "/pillar/move" },
      };
    }
    return {
      headline: "Leistungsfenster nutzen",
      rationale: "Starke Bereitschaft — heute ist Raum für eine Qualitätseinheit.",
      steps: [
        "Geplante Schlüsseleinheit freigeben.",
        "Intensität sauber steuern, nicht überziehen.",
        "Recovery aktiv unterstützen (Cooldown, Protein, Schlaf).",
      ],
      cta: { label: "Post-Workout Fuel", href: "/pillar/fuel" },
    };
  }

  if (pk === "fuel") {
    const proteinGap = Math.max(0, today.proteinTarget - today.protein);
    const lowHydration = today.hydration < 2;
    if (b === "low" || proteinGap > 30) {
      return {
        headline: "Fuel nachschärfen",
        rationale:
          proteinGap > 30
            ? `Noch ${Math.round(proteinGap)} g Protein bis zum Ziel — verteilt auffüllen.`
            : "Mehrere Fuel-Hebel liegen heute unter Ziel.",
        steps: [
          "Protein auf 3–4 Mahlzeiten verteilen (je 25–40 g).",
          lowHydration
            ? "Hydration in drei Blöcke aufteilen (Morgen/Mittag/Nachmittag)."
            : "Hydration konstant halten, mit Elektrolyten ergänzen.",
          "Eine ballaststoffreiche Mahlzeit ergänzen (Gemüse/Hülsenfrüchte).",
          "Abendessen früh und nicht zu schwer planen.",
        ],
        cta: { label: "Passende Produkte (Shop)", href: "/discover" },
      };
    }
    if (b === "mid") {
      return {
        headline: "Fuel konsistent halten",
        rationale: "Gute Basis — Timing und Verteilung machen den Unterschied.",
        steps: [
          "Protein gleichmäßig über den Tag verteilen.",
          "Kohlenhydrate an die Belastung koppeln.",
          "Letzte Mahlzeit 2–3 h vor dem Schlafen.",
        ],
        cta: { label: "Makro-Verteilung ansehen", href: "/pillar/fuel" },
      };
    }
    return {
      headline: "Fuel im Ziel",
      rationale: "Deine Ernährung stützt den Score — Kurs halten.",
      steps: [
        "Bewährte Mahlzeitenstruktur beibehalten.",
        "Hydration auch an ruhigen Tagen sichern.",
        "Supplement-Plan konsequent einhalten.",
      ],
      cta: { label: "Mikro & Supplements", href: "/pillar/fuel" },
    };
  }

  // mind
  if (b === "low") {
    return {
      headline: "Mentales Fenster öffnen",
      rationale: "Stress/Fokus belasten heute deinen Score — bewusst entlasten.",
      steps: [
        "8-Minuten-Atemprotokoll (Box-Breathing) am Vormittag.",
        "Single-Tasking: einen Fokusblock von 25 Min ohne Ablenkung.",
        "Kurze Bewegungspausen alle 90 Min.",
        "Bildschirmzeit am Abend bewusst reduzieren.",
      ],
      avoid: "Keine Reizüberflutung am späten Abend.",
      cta: { label: "Check-in mit Atemübung", href: "/checkin" },
    };
  }
  if (b === "mid") {
    return {
      headline: "Fokus schützen",
      rationale: "Stabile mentale Basis — Routinen halten sie oben.",
      steps: [
        "Zwei klare Fokusblöcke einplanen.",
        "Eine kurze Atem- oder Achtsamkeitsübung einbauen.",
        "Pausen aktiv statt am Bildschirm gestalten.",
      ],
      cta: { label: "Mentales Fenster ansehen", href: "/pillar/mind" },
    };
  }
  return {
    headline: "Mentale Klarheit nutzen",
    rationale: "Starkes Fenster — gut für anspruchsvolle Aufgaben.",
    steps: [
      "Wichtigste Aufgabe in den klarsten Block legen.",
      "Routine beibehalten, nicht überreizen.",
      "Abends bewusst herunterfahren, um den Zustand zu sichern.",
    ],
    cta: { label: "Mind-Details", href: "/pillar/mind" },
  };
}
