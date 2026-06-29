/**
 * Article Generator — selects a topic and generates a structured health-education
 * article via the Replit AI Integrations OpenAI proxy.
 *
 * Topic selection is deterministic per date (hash-based) when no score context
 * is provided. When a score context (pillar band + gaps) is passed, the generator
 * steers toward the weakest pillar's topics. Safety filter runs after generation;
 * on failure it retries once, then falls back to the seed article for the given date.
 */

import OpenAI from "openai";
import { getCoachClient } from "../openaiClient";
import { checkArticleSafety, articleToScanText, ARTICLE_DISCLAIMER } from "./safety";

// ── Topic clusters ───────────────────────────────────────────────────────────

export type TopicClusterId =
  | "sleep_quality"
  | "hrv_nervous_system"
  | "cortisol_stress"
  | "sleep_muscle"
  | "zone2_cardio"
  | "strength_recovery"
  | "protein_timing"
  | "chrono_nutrition"
  | "gut_health"
  | "focus_dopamine"
  | "breathwork_meditation"
  | "cold_heat_exposure"
  | "mobility_fascia";

export interface TopicCluster {
  id: TopicClusterId;
  label: string;
  category: "Schlaf" | "Stress" | "Fokus" | "Körper" | "Training" | "Ernährung" | "Regeneration";
  pillarRelevance: ("recover" | "move" | "fuel" | "mind")[];
  promptHint: string;
}

export const TOPIC_CLUSTERS: TopicCluster[] = [
  {
    id: "sleep_quality",
    label: "Schlafqualität & Schlafarchitektur",
    category: "Schlaf",
    pillarRelevance: ["recover"],
    promptHint: "Schlafarchitektur, Tiefschlaf, REM, Schlafeffizienz, Schlafkonsistenz",
  },
  {
    id: "hrv_nervous_system",
    label: "HRV & autonomes Nervensystem",
    category: "Regeneration",
    pillarRelevance: ["recover"],
    promptHint: "Herzratenvariabilität, Sympathikus, Parasympathikus, autonome Balance, Erholung",
  },
  {
    id: "cortisol_stress",
    label: "Cortisol & Stressregulation",
    category: "Stress",
    pillarRelevance: ["mind", "recover"],
    promptHint: "Cortisol, Stressreaktion, chronischer Stress, Erholungsphasen, Allostase",
  },
  {
    id: "sleep_muscle",
    label: "Schlaf & Muskelregeneration",
    category: "Schlaf",
    pillarRelevance: ["recover", "move"],
    promptHint: "Tiefschlaf, Wachstumshormon, Muskelproteinsynthese, Regeneration nach Training",
  },
  {
    id: "zone2_cardio",
    label: "Zone-2-Training & aerobe Basis",
    category: "Training",
    pillarRelevance: ["move"],
    promptHint: "Zone 2, aerobe Basis, Mitochondrien, VO2max, Ausdauer, Laktat",
  },
  {
    id: "strength_recovery",
    label: "Krafttraining & Erholung",
    category: "Training",
    pillarRelevance: ["move", "recover"],
    promptHint: "Progressive Überladung, ACWR, Belastungssteuerung, Deload, Muskelkater",
  },
  {
    id: "protein_timing",
    label: "Protein & Mahlzeiten-Timing",
    category: "Ernährung",
    pillarRelevance: ["fuel"],
    promptHint: "Proteinbedarf, Mahlzeiten-Timing, anaboles Fenster, Leucin, Muskelaufbau",
  },
  {
    id: "chrono_nutrition",
    label: "Chrono-Nutrition & zirkadianer Rhythmus",
    category: "Ernährung",
    pillarRelevance: ["fuel", "recover"],
    promptHint: "Chrono-Ernährung, zirkadianer Rhythmus, Mahlzeitenverteilung, Insulin, Melatonin",
  },
  {
    id: "gut_health",
    label: "Darmgesundheit & Mikrobiom",
    category: "Ernährung",
    pillarRelevance: ["fuel", "mind"],
    promptHint: "Mikrobiom, Darm-Hirn-Achse, Ballaststoffe, Probiotika, Darmflora, Serotonin",
  },
  {
    id: "focus_dopamine",
    label: "Fokus & Dopamin-Regulation",
    category: "Fokus",
    pillarRelevance: ["mind"],
    promptHint: "Dopamin, Fokus, kognitive Leistung, Deep Work, Ablenkungen, Reward-System",
  },
  {
    id: "breathwork_meditation",
    label: "Atemarbeit & Meditation",
    category: "Stress",
    pillarRelevance: ["mind", "recover"],
    promptHint: "Atemübungen, Meditation, Achtsamkeit, Parasympathikus, Stressabbau, Box-Breathing",
  },
  {
    id: "cold_heat_exposure",
    label: "Kälte & Wärme-Exposition",
    category: "Regeneration",
    pillarRelevance: ["recover"],
    promptHint: "Kaltduschen, Eisbad, Sauna, Hormesis, Wärme-Kälte-Wechsel, braunes Fettgewebe",
  },
  {
    id: "mobility_fascia",
    label: "Mobilität & Faszienarbeit",
    category: "Körper",
    pillarRelevance: ["move", "recover"],
    promptHint: "Mobilität, Faszien, Beweglichkeit, Foam Rolling, Dehnübungen, Gelenkgesundheit",
  },
];

// ── Score context (pseudonymized) ────────────────────────────────────────────

export interface ArticleScoreContext {
  /** Score band: low/moderate/good/peak */
  band: string;
  /** Pillar gaps: which pillars are weakest */
  weakPillars: ("recover" | "move" | "fuel" | "mind")[];
}

// ── Topic selection ──────────────────────────────────────────────────────────

function hashDate(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Select a topic cluster for the given date. When score context is provided
 * (weakest pillars), the selection is steered toward relevant topics.
 * Falls back to deterministic date-hash rotation so every day gets a new topic.
 */
export function selectTopic(
  dateStr: string,
  scoreCtx?: ArticleScoreContext | null,
  excludedTopics: string[] = [],
  prioritizedTopics: string[] = [],
): TopicCluster {
  let candidates = TOPIC_CLUSTERS.filter((t) => !excludedTopics.includes(t.id));

  if (candidates.length === 0) {
    candidates = TOPIC_CLUSTERS;
  }

  // If we have score context, prefer topics relevant to weak pillars
  if (scoreCtx && scoreCtx.weakPillars.length > 0) {
    const relevant = candidates.filter((t) =>
      t.pillarRelevance.some((p) => scoreCtx.weakPillars.includes(p)),
    );
    if (relevant.length > 0) candidates = relevant;
  }

  // Prioritized topics override everything else
  if (prioritizedTopics.length > 0) {
    const prio = candidates.filter((t) => prioritizedTopics.includes(t.id));
    if (prio.length > 0) candidates = prio;
  }

  // Deterministic selection by date hash
  const idx = hashDate(dateStr) % candidates.length;
  return candidates[idx]!;
}

// ── Generation prompt ────────────────────────────────────────────────────────

export interface GeneratedArticleData {
  title: string;
  subtitle: string;
  teaser: string;
  intro: string;
  body: string;
  foodloopRelevance: string;
  dailyAction: string;
  summaryTakeaways: string[];
  quizQuestion: string;
  quizAnswers: string[];
  correctAnswerIndex: number;
  personalizationReason: string;
  readingTimeMin: number;
}

function buildGenerationPrompt(topic: TopicCluster, scoreCtx?: ArticleScoreContext | null): string {
  const personalizationHint = scoreCtx
    ? `Der Nutzer hat folgende Score-Situation: Band "${scoreCtx.band}", schwache Säulen: ${scoreCtx.weakPillars.join(", ")}. Passe Ton und Relevanz entsprechend an.`
    : "";

  return `Du bist ein erfahrener Gesundheitsjournalist, der für die FoodLoop App hochwertigen Gesundheits-Content auf Deutsch schreibst. 

THEMA: ${topic.label}
KONTEXT: ${topic.promptHint}
KATEGORIE: ${topic.category}
${personalizationHint}

Erstelle einen vollständigen Gesundheits-Bildungsartikel auf Deutsch. Der Artikel muss:
- Wissenschaftlich seriös, aber leicht verständlich sein (kein Fachjargon ohne Erklärung)
- Keine Diagnosen stellen oder medizinische Empfehlungen geben
- Keine Medikamente, Dosierungen oder Verschreibungen erwähnen
- Keine absoluten Kaloriendefizite über 500 kcal/Tag empfehlen
- Niemals sagen, FoodLoop ersetzt einen Arzt
- Immer in der "du"-Form auf Deutsch

Antworte AUSSCHLIESSLICH mit einem JSON-Objekt in diesem exakten Format (keine anderen Texte):

{
  "title": "Haupttitel (max. 70 Zeichen)",
  "subtitle": "Untertitel (max. 100 Zeichen)",
  "teaser": "2-Satz-Teaser für die Artikelkarte (max. 180 Zeichen)",
  "intro": "Einleitung (2-3 Absätze, ca. 200 Wörter)",
  "body": "Hauptteil (3-5 Abschnitte mit Zwischentiteln via ###, ca. 400-500 Wörter)",
  "foodloopRelevance": "Wie hängt das mit FoodLoop-Pillars zusammen? (1-2 Absätze, ca. 80 Wörter)",
  "dailyAction": "1 konkreter Tagesimpuls (1-2 Sätze, umsetzbar heute)",
  "summaryTakeaways": ["Takeaway 1 (max. 120 Zeichen)", "Takeaway 2", "Takeaway 3"],
  "quizQuestion": "Eine Wissensfrage zum Artikel",
  "quizAnswers": ["Antwort A", "Antwort B (korrekt)", "Antwort C"],
  "correctAnswerIndex": 1,
  "personalizationReason": "Kurz: Warum dieses Thema heute? (1 Satz)",
  "readingTimeMin": 4
}`;
}

// ── Article generation ───────────────────────────────────────────────────────

export interface GenerationResult {
  data: GeneratedArticleData;
  topicCategory: string;
  safetyPassed: boolean;
  safetyViolations: string[];
  usedFallback: boolean;
}

/**
 * Generate an article for the given date.
 * Returns null if the OpenAI client is unavailable (caller uses seed fallback).
 */
export async function generateArticle(
  dateStr: string,
  scoreCtx?: ArticleScoreContext | null,
  excludedTopics: string[] = [],
  prioritizedTopics: string[] = [],
): Promise<GenerationResult | null> {
  const openai = getCoachClient();
  if (!openai) return null;

  const topic = selectTopic(dateStr, scoreCtx, excludedTopics, prioritizedTopics);

  async function attempt(): Promise<GeneratedArticleData | null> {
    try {
      const response = await openai!.chat.completions.create({
        model: "gpt-4o-mini",
        max_completion_tokens: 2048,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Du bist ein Gesundheitsjournalist. Erstelle strukturierte JSON-Artikel. Keine Diagnosen, keine Medikamente, kein medizinischer Rat.",
          },
          { role: "user", content: buildGenerationPrompt(topic, scoreCtx) },
        ],
      });

      const raw = response.choices[0]?.message?.content ?? "";
      const parsed = JSON.parse(raw) as Partial<GeneratedArticleData>;

      // Validate required fields
      if (
        !parsed.title ||
        !parsed.intro ||
        !parsed.body ||
        !Array.isArray(parsed.summaryTakeaways) ||
        parsed.summaryTakeaways.length < 3
      ) {
        return null;
      }

      return {
        title: parsed.title,
        subtitle: parsed.subtitle ?? "",
        teaser: parsed.teaser ?? parsed.intro.slice(0, 180),
        intro: parsed.intro,
        body: parsed.body,
        foodloopRelevance: parsed.foodloopRelevance ?? "",
        dailyAction: parsed.dailyAction ?? "",
        summaryTakeaways: parsed.summaryTakeaways.slice(0, 3),
        quizQuestion: parsed.quizQuestion ?? "",
        quizAnswers: Array.isArray(parsed.quizAnswers) ? parsed.quizAnswers.slice(0, 3) : [],
        correctAnswerIndex: typeof parsed.correctAnswerIndex === "number" ? parsed.correctAnswerIndex : 0,
        personalizationReason:
          parsed.personalizationReason ?? `Thema: ${topic.label}, Datum: ${dateStr}`,
        readingTimeMin: typeof parsed.readingTimeMin === "number" ? parsed.readingTimeMin : 4,
      };
    } catch {
      return null;
    }
  }

  // Attempt 1
  let data = await attempt();
  let usedFallback = false;

  if (!data) {
    usedFallback = true;
    return null;
  }

  // Safety check
  const fullText = articleToScanText({ ...data, subtitle: data.subtitle });
  let safety = checkArticleSafety(fullText);

  if (!safety.passed) {
    // Retry once
    data = await attempt();
    if (!data) return null;
    const fullText2 = articleToScanText({ ...data, subtitle: data.subtitle });
    safety = checkArticleSafety(fullText2);
    if (!safety.passed) {
      usedFallback = true;
      return null;
    }
  }

  return {
    data,
    topicCategory: topic.category,
    safetyPassed: safety.passed,
    safetyViolations: safety.violations,
    usedFallback,
  };
}
