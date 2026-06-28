import { Router, type IRouter } from "express";
import { requireAuth } from "../lib/auth";
import { requireEntitlement } from "../lib/billing";

const router: IRouter = Router();

const VALID_KEYS = new Set(["recover", "move", "fuel", "mind"]);

const PROTOCOL_COPY: Record<
  string,
  { headline: string; rationale: string; steps: string[]; avoid: string | null }
> = {
  recover: {
    headline: "Aktive Regeneration & HRV-Optimierung",
    rationale:
      "Dein Recover-Score zeigt erhöhten Regenerationsbedarf. Gezielte Maßnahmen heute verbessern deine HRV bis morgen messbar.",
    steps: [
      "20 Minuten NSDR (Non-Sleep Deep Rest) am Nachmittag einplanen",
      "Koffein-Stopp spätestens 13:00 Uhr einhalten",
      "Abendtemperatur im Schlafzimmer auf 17–19 °C senken",
      "30 Minuten vor dem Schlafen kein blaues Licht – Brillen-Filter oder Modus aktivieren",
      "Atemübung: 4-7-8 Methode, 3 Runden vor dem Einschlafen",
    ],
    avoid:
      "Intensives Training, Alkohol und spätes Essen (nach 20:00 Uhr) heute vermeiden.",
  },
  move: {
    headline: "Belastungssteuerung & Trainingsoptimierung",
    rationale:
      "Dein ACWR und deine Herzfrequenz-Daten geben klare Signale für die heutige Trainingsintensität.",
    steps: [
      "Warm-up: 10 Minuten Mobility mit Fokus auf Hüfte und Schultern",
      "Haupteinheit gemäß deiner aktuellen Belastungszone (60–75 % HFmax)",
      "Cool-down: 5–10 Minuten leichtes Gehen + statisches Dehnen",
      "Trainingsdaten direkt nach der Einheit loggen für optimales ACWR-Tracking",
      "Hydration: 500 ml Wasser pro Trainingsstunde extra",
    ],
    avoid: "Maximale Intensität und Wettkampfbelastung an diesem Tag vermeiden.",
  },
  fuel: {
    headline: "Chronobiologische Ernährungsoptimierung",
    rationale:
      "Deine Makros und das Mahlzeiten-Timing sind entscheidend für Score-Optimierung und Energielevel.",
    steps: [
      "Erstes Mahlzeitfenster: 8–10 Uhr (Protein-first: mind. 30 g Protein zum Frühstück)",
      "Mittagessen als größte Mahlzeit: ausgewogene Makros inkl. komplexe Kohlenhydrate",
      "Pre-Workout Snack: leicht verdauliche Kohlenhydrate 60–90 min vor Training",
      "Letztes Mahlzeitfenster: spätestens 19:30 Uhr",
      "Supplement-Check: Magnesium und Omega-3 zum Abendessen einplanen",
    ],
    avoid: "Hochverarbeitete Lebensmittel, Zucker nach 15 Uhr und Alkohol heute.",
  },
  mind: {
    headline: "Kognitive Optimierung & Mentale Erholung",
    rationale:
      "Dein Burnout-Risiko und deine kognitive Prognose zeigen Handlungsbedarf für heute.",
    steps: [
      "Morgen-Ritual: 10 Minuten Meditation oder Atemübung vor dem ersten Meeting",
      "Tiefes Fokus-Fenster: 90-Minuten-Block ohne Unterbrechungen (Handy stumm)",
      "Mikropause jede Stunde: 5 Minuten Bewegung oder Blick aus dem Fenster (Weitsicht)",
      "Social-Media-Stopp: ab 20:00 Uhr keine weiteren Feeds/Nachrichten",
      "Tagesabschluss: 3 positive Ereignisse des Tages notieren (Gratitude-Journaling)",
    ],
    avoid: "Multitasking, lange Bildschirmnutzung nach 21 Uhr und stressige Gespräche vor dem Schlafen.",
  },
};

/**
 * GET /api/pillar/:key/protocol
 *
 * Returns the full "Protokoll heute" detail for the requested pillar.
 * Gated behind Athlete / Longevity entitlement; free users get HTTP 402.
 */
router.get(
  "/:key/protocol",
  requireAuth,
  requireEntitlement("athlete", "longevity"),
  (req, res) => {
    const key = String(req.params["key"] ?? "");
    if (!VALID_KEYS.has(key)) {
      res.status(400).json({ error: "invalid_pillar", message: `Unbekannte Säule: ${key}` });
      return;
    }

    const proto = PROTOCOL_COPY[key]!;
    const tier = req.dbUser?.entitlement ?? "athlete";

    res.json({
      key,
      tier,
      headline: proto.headline,
      rationale: proto.rationale,
      steps: proto.steps,
      avoid: proto.avoid,
    });
  },
);

export default router;
