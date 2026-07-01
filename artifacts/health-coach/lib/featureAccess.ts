/**
 * Central feature access matrix for FoodLoop.
 *
 * Single source of truth for which subscription tier unlocks which features.
 * All feature-gating in the app MUST go through `canAccessFeature(tier, key)` —
 * no code should compare tier strings directly.
 *
 * The "demo" tier always returns true for every feature (demo account bypasses
 * all gates without triggering real payments).
 */

export type FeatureKey =
  | "biological_score"
  | "pillar_overview"
  | "daily_checkin"
  | "score_detail"
  | "score_trend_7d"
  | "score_trend_30d"
  | "score_trend_90d"
  | "ai_coach_chat"
  | "ai_coach_daily_plan"
  | "ai_coach_weekly_review"
  | "ai_coach_roles"
  | "pillar_protocol_steps"
  | "pillar_plan_full"
  | "recover_hrv_fingerprint"
  | "recover_sleep_root_cause"
  | "recover_wind_down"
  | "recover_smart_alarm"
  | "move_training_calibration"
  | "move_injury_risk"
  | "move_vo2max"
  | "move_run_plans"
  | "fuel_macro_tracker"
  | "fuel_meal_planner"
  | "fuel_metabolism_fingerprint"
  | "fuel_barcode_scan"
  | "fuel_photo_analysis"
  | "fuel_chrono_nutrition"
  | "mind_burnout_risk"
  | "mind_cognitive_forecast"
  | "mind_dopamine_state"
  | "mind_mood_correlation"
  | "mind_resilience_program"
  | "connect_loop_match"
  | "shop_supplements"
  | "rewards_program"
  | "corporate_dashboard"
  | "prevention_sharing"
  | "lab_timeline_clinical"
  | "digital_twin"
  | "community_challenges";

export type EntitlementTier = "free" | "athlete" | "longevity" | "demo";

export interface FeatureDefinition {
  label: string;
  description: string;
  requiredTier: "athlete" | "longevity" | null;
  tiers: EntitlementTier[];
  comingSoon?: boolean;
  addOn?: boolean;
}

export const FEATURE_MATRIX: Record<FeatureKey, FeatureDefinition> = {
  biological_score: {
    label: "Biological Score",
    description: "Dein täglicher Gesundheitsscore aus vier Säulen.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  pillar_overview: {
    label: "Säulen-Übersicht",
    description: "Recover, Move, Fuel & Mind auf einen Blick.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  daily_checkin: {
    label: "Täglicher Check-in",
    description: "Subjektiver 5-Punkte Check-in, der deinen Score bewegt.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  score_detail: {
    label: "Score-Details",
    description: "Treiber, Konfidenz und vollständige Auflösung des Scores.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  score_trend_7d: {
    label: "7-Tage Score-Verlauf",
    description: "Trendkurve deines Biological Score der letzten Woche.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  score_trend_30d: {
    label: "30-Tage Score-Verlauf",
    description: "Trendkurve über 30 Tage mit Min/Ø/Max-Auswertung.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  score_trend_90d: {
    label: "90-Tage Score-Verlauf",
    description: "Langzeit-Trendanalyse über drei Monate.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  ai_coach_chat: {
    label: "AI-Coach Chat",
    description: "Stelle dem Coach persönliche Gesundheitsfragen in Echtzeit.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  ai_coach_daily_plan: {
    label: "AI-Coach Tagesplan",
    description: "Dein personalisierter AI-Coach Tageseinstieg & Zusammenfassung.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  ai_coach_weekly_review: {
    label: "AI-Coach Wochenreview",
    description: "Wöchentliche Auswertung und Anpassung deiner Ziele.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  ai_coach_roles: {
    label: "Coach-Rollen",
    description: "Wähle zwischen Performance-, Longevity- und Rehab-Coach.",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
  },
  pillar_protocol_steps: {
    label: "Vollständige Protokoll-Schritte",
    description: "Alle Schritte, Hinweise und Maßnahmen deines täglichen Pillar-Protokolls.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  pillar_plan_full: {
    label: "Vollständiger Pillar-Plan",
    description: "Detaillierter Plan für alle vier Säulen inkl. Wochenziele.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  recover_hrv_fingerprint: {
    label: "HRV-Fingerabdruck",
    description: "14-Tage HRV-Trend, Baseline-Vergleich und Erholungsband.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  recover_sleep_root_cause: {
    label: "Schlaf-Ursachenanalyse",
    description: "Deterministische Faktoren-Analyse deiner Schlafqualität.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  recover_wind_down: {
    label: "Wind-Down & Smart-Alarm",
    description: "Personalisierte Abendroutine und optimales Weckfenster.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  recover_smart_alarm: {
    label: "Smart-Alarm",
    description: "Modelliertes Weckfenster im Leichtschlaf.",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
    comingSoon: true,
  },
  move_training_calibration: {
    label: "Trainings-Kalibrierung & ACWR",
    description: "Belastungssteuerung, ACWR-Score und Trainingsempfehlung.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  move_injury_risk: {
    label: "Verletzungsrisiko",
    description: "Deterministisches Verletzungsrisiko basierend auf Belastung & Schlaf.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  move_vo2max: {
    label: "VO₂max-Schätzung",
    description: "Aerobe Kapazitätsschätzung aus Herzfrequenz und Laufstrecke.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  move_run_plans: {
    label: "Laufpläne",
    description: "Strukturierte 5K/10K/Halbmarathon Trainingspläne.",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
  },
  fuel_macro_tracker: {
    label: "Makro-Tracker",
    description: "Live-Tracking deiner Protein-, Kohlenhydrat- und Fettziele.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  fuel_meal_planner: {
    label: "Mahlzeiten-Planer",
    description: "Tag-, Wochen- und Einkaufslisten-Planung aus der Mahlzeit-Bibliothek.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  fuel_metabolism_fingerprint: {
    label: "Stoffwechsel-Fingerprint",
    description: "Gemessener TDEE aus Energiebilanz und Gewichtstrend — keine Schätzung.",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
  },
  fuel_barcode_scan: {
    label: "Barcode-Scanner",
    description: "Lebensmittel per Kamera-Scan aus Open Food Facts hinzufügen.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  fuel_photo_analysis: {
    label: "Foto-Ernährungsanalyse",
    description: "GPT-4o Vision analysiert dein Mahlzeit-Foto und loggt Makros.",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
  },
  fuel_chrono_nutrition: {
    label: "Chrono-Ernährung",
    description: "Mahlzeiten-Timing abgestimmt auf deinen zirkadianen Rhythmus.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  mind_burnout_risk: {
    label: "Burnout-Risiko",
    description: "Deterministisches Burnout-Risiko aus Score und Verhaltensmustern.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  mind_cognitive_forecast: {
    label: "Kognitive Tagesprognose",
    description: "Prognose deiner Fokus- und Entscheidungsqualität für heute.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  mind_dopamine_state: {
    label: "Dopamin-Status",
    description: "Aktueller Dopamin-Level und Empfehlung für mentale Energie.",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
  },
  connect_loop_match: {
    label: "Loop-Match",
    description: "Deterministisches Partner-Matching nach deiner schwächsten Säule.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  shop_supplements: {
    label: "Shop & Supplement-Empfehlungen",
    description: "Evidenz-basierte Supplement-Empfehlungen mit Score-to-Cart.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  rewards_program: {
    label: "Rewards-Programm",
    description: "Punkte sammeln & gegen Vorteile einlösen.",
    requiredTier: null,
    tiers: ["free", "athlete", "longevity", "demo"],
  },
  corporate_dashboard: {
    label: "Corporate-Dashboard",
    description: "Aggregiertes, anonymisiertes Arbeitgeber-Dashboard (n≥10).",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
    addOn: true,
  },
  mind_mood_correlation: {
    label: "Stimmungs-Biomarker-Korrelation",
    description: "Pearson-Korrelation zwischen Stimmung und deinen Gesundheitsmetriken.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  mind_resilience_program: {
    label: "Resilienz-Aufbauprogramm",
    description: "12-Wochen progressives Hormese-Programm mit HRV-Tracking.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  prevention_sharing: {
    label: "Prävention & Versicherung",
    description:
      "Teile anonymisierte Gesundheitsdaten mit Versicherungen und Präventionsprogrammen. Erfordert Athlete-Tarif + DSGVO-Einwilligung (Block H).",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  lab_timeline_clinical: {
    label: "Lab Timeline",
    description:
      "CGM-Verläufe, Laborwerte und EKG-Daten synchronisieren. Erfordert Longevity-Tarif + DSGVO-Einwilligung für klinische Daten (Block M).",
    requiredTier: "longevity",
    tiers: ["longevity", "demo"],
  },
  digital_twin: {
    label: "Digitaler Zwilling",
    description: "3D-Hologramm deines Körpers mit Score-Visualisierung und rotierbarem Anatomie-Modell.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
  community_challenges: {
    label: "Community-Challenges",
    description: "Wöchentliche Gruppen-Challenges mit Leaderboard und Check-in-Tracking.",
    requiredTier: "athlete",
    tiers: ["athlete", "longevity", "demo"],
  },
};

/**
 * Returns true when the given tier has access to the given feature key.
 *
 * - "demo" always returns true (demo account bypasses all gates).
 * - "comingSoon" features return false for all non-demo tiers.
 * - Otherwise checks the feature's allowed `tiers` array.
 */
export function canAccessFeature(tier: EntitlementTier, key: FeatureKey): boolean {
  if (tier === "demo") return true;
  const feature = FEATURE_MATRIX[key];
  if (!feature) return false;
  if (feature.comingSoon) return false;
  return feature.tiers.includes(tier);
}

/**
 * Returns features available exclusively in the given tier (not in lower tiers).
 * Used by the pricing screen to build per-tier feature lists.
 */
export function featuresForTier(tier: EntitlementTier): FeatureDefinition[] {
  return Object.values(FEATURE_MATRIX).filter((f) =>
    f.tiers.includes(tier) && !f.comingSoon && !f.addOn,
  );
}

/**
 * Returns features unlocked by upgrading FROM the current tier TO the target tier.
 * Used in upsell modals to show what the user would gain.
 */
export function upgradeFeatures(
  from: EntitlementTier,
  to: EntitlementTier,
): FeatureDefinition[] {
  return Object.values(FEATURE_MATRIX).filter(
    (f) => f.tiers.includes(to) && !f.tiers.includes(from) && !f.comingSoon,
  );
}

/**
 * Global flag: during the Testphase all plans are €0 — no real Stripe checkout.
 * The chosen tier sets feature-gating locally via AsyncStorage.
 * Flip to false when real billing goes live.
 */
export const TEST_PHASE_FREE_PLANS = false;

export type SubscriptionStatus =
  | "none"
  | "test_active"
  | "active"
  | "past_due"
  | "cancelled";

/** List price per tier (cents). */
export const PRICE_CENTS: Record<"athlete" | "longevity", number> = {
  athlete: 999,
  longevity: 7999,
};

/** @deprecated Use PRICE_CENTS. Kept for backward compatibility. */
export const FUTURE_PRICE_CENTS = PRICE_CENTS;

/** Human-readable price strings for UI display. */
export const TIER_PRICE_DISPLAY: Record<"athlete" | "longevity", string> = {
  athlete: "€9,99 / Monat",
  longevity: "€79,99 / Monat",
};

/**
 * Derive the recommended onboarding plan from the user's top goal id.
 * - "longevity" → Longevity
 * - Any performance/body-composition goal → Athlete
 * - Fallback → Free (e.g. "just starting")
 */
export function suggestTierForGoal(goalId: string): EntitlementTier {
  if (goalId === "longevity") return "longevity";
  if (["fatloss", "muscle", "energy", "recovery", "sleep", "mind"].includes(goalId)) return "athlete";
  return "free";
}
