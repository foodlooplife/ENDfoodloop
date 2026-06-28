import OpenAI from "openai";

/**
 * The model used for the AI Coach. Accessed through the Replit AI Integrations
 * OpenAI-compatible proxy — no own API key required.
 */
export const COACH_MODEL = "gpt-5.4";

let client: OpenAI | null = null;

/**
 * Returns a singleton OpenAI client wired to the Replit AI Integrations proxy,
 * or `null` when the proxy env vars are not configured. Callers must treat a
 * `null` client (or any thrown error) as "AI unavailable" and fall back to the
 * deterministic Coach.
 */
export function getCoachClient(): OpenAI | null {
  const baseURL = process.env["AI_INTEGRATIONS_OPENAI_BASE_URL"];
  const apiKey = process.env["AI_INTEGRATIONS_OPENAI_API_KEY"];
  if (!baseURL || !apiKey) return null;
  if (!client) {
    client = new OpenAI({ baseURL, apiKey });
  }
  return client;
}
