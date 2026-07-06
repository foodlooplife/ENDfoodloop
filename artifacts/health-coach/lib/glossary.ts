/**
 * FoodLoop Glossary — zentrale Quelle für alle erklärbaren Begriffe.
 *
 * Jeder Eintrag hat eine stabile `id`, einen deutschen `title` und einen
 * kurzen deutschen `body`. Diese Texte werden von Info-Sheets, Coach-Marks
 * und dem Mini-Recap verwendet — niemals verstreut über die App.
 */

export interface GlossaryEntry {
  id: string;
  title: string;
  body: string;
  /** Optional: Icon-Name aus @expo/vector-icons Feather */
  icon?: string;
}

export const GLOSSARY: Record<string, GlossaryEntry> = {
  // ── Score & Pillars ─────────────────────────────────────────────────────
  biological_score: {
    id: "biological_score",
    title: "Biologischer Score",
    body: "Dein täglicher Gesundheitswert von 0–100, berechnet aus vier Säulen: Recover, Move, Fuel und Mind. Er basiert auf deinen Messwerten der letzten 28 Tage und zeigt, wie gut du heute im Vergleich zu deiner eigenen Baseline dastehst.",
    icon: "activity",
  },
  life_score: {
    id: "life_score",
    title: "Life Score",
    body: "Der Life Score erweitert den Biologischen Score um drei soziale Dimensionen: Konsistenz (Beständigkeit), Lifestyle und soziale Aktivität. Er macht 20 % deines Gesamtbildes aus. Auch er erklärt nur — die Score-Berechnung bleibt deterministisch.",
    icon: "star",
  },
  baseline: {
    id: "baseline",
    title: "Baseline (28-Tage-Referenz)",
    body: "Die Baseline ist dein persönlicher Durchschnitt der letzten 28 Tage. Dein Score zeigt nicht, ob du gut oder schlecht bist, sondern ob du heute über oder unter deiner eigenen Norm liegst. Das macht den Score fair und individuell.",
    icon: "bar-chart-2",
  },
  limiting_pillar: {
    id: "limiting_pillar",
    title: "Limitierende Säule",
    body: "Die Säule mit dem niedrigsten Score zieht deinen Gesamtscore am stärksten nach unten. FoodLoop zeigt sie hervorgehoben, damit du weißt, wo heute der größte Hebel ist. Recover ist häufig der Engpass nach intensivem Training.",
    icon: "alert-circle",
  },
  z_score: {
    id: "z_score",
    title: "z-Score-Normalisierung",
    body: "Jede Metrik (z. B. HRV, Schritte, Schlaf) wird in Standardabweichungen von deiner 28-Tage-Baseline gemessen. Das nennt sich z-Score. So ist ein HRV-Wert von 60 ms für dich vielleicht sehr gut, für jemand anderen normal — der Score ist immer relativ zu dir.",
    icon: "trending-up",
  },

  // ── Recover ─────────────────────────────────────────────────────────────
  hrv: {
    id: "hrv",
    title: "HRV (Herzratenvariabilität)",
    body: "HRV misst die Zeitabstände zwischen aufeinanderfolgenden Herzschlägen. Eine hohe Variabilität zeigt, dass dein autonomes Nervensystem gut auf Stress reagieren kann. Niedrige HRV deutet auf Erschöpfung oder Übertraining hin — ideal für Erholungs-Check.",
    icon: "heart",
  },
  sleep_efficiency: {
    id: "sleep_efficiency",
    title: "Schlafeffizienz",
    body: "Der Anteil der Bettzeit, den du tatsächlich schläfst. Eine Effizienz von 85 % bedeutet: Du liegst 8 Stunden im Bett und schläfst 6,8 Stunden. Werte über 85 % gelten als gut. Schlechte Effizienz deutet auf häufiges Aufwachen oder Einschlafschwierigkeiten hin.",
    icon: "moon",
  },
  resting_hr: {
    id: "resting_hr",
    title: "Ruhepuls",
    body: "Dein Herzschlag in Ruhe (typisch 50–80 Schläge/Minute). Ein niedriger Ruhepuls deutet auf gute kardiovaskuläre Fitness hin. Erhöhter Ruhepuls (> +5 BPM über Baseline) ist ein frühes Zeichen für Übertraining oder Erkrankung.",
    icon: "heart",
  },

  // ── Move ─────────────────────────────────────────────────────────────────
  training_load: {
    id: "training_load",
    title: "Trainingsbelastung (Load)",
    body: "Ein kombiniertes Maß für Intensität und Dauer deines Trainings. Zu hohe Last ohne ausreichende Erholung erhöht das Verletzungsrisiko. Das Akut-/Chronik-Verhältnis (ACWR) zeigt, ob deine aktuelle Last zu deiner langfristigen Fitness passt.",
    icon: "zap",
  },
  acwr: {
    id: "acwr",
    title: "ACWR (Akut-/Chronik-Belastungsverhältnis)",
    body: "Vergleich deiner Trainingsbelastung der letzten Woche (akut) mit dem 4-Wochen-Durchschnitt (chronisch). Ein ACWR zwischen 0,8–1,3 gilt als sicherer Bereich. Darüber steigt das Verletzungsrisiko deutlich — der Move-Pillar zeigt dir diesen Wert.",
    icon: "bar-chart-2",
  },

  // ── Fuel ─────────────────────────────────────────────────────────────────
  meal_timing: {
    id: "meal_timing",
    title: "Meal Timing",
    body: "Wann du isst, beeinflusst deinen Schlaf, deine Energielevel und deinen Stoffwechsel. Das Meal-Timing-Score bewertet, ob deine Mahlzeiten gleichmäßig verteilt sind und du mindestens 2–3 Stunden vor dem Schlafen aufgehört hast zu essen.",
    icon: "clock",
  },
  tdee: {
    id: "tdee",
    title: "TDEE (Tagesenergiebedarf)",
    body: "Total Daily Energy Expenditure — dein geschätzter Gesamtenergieverbrauch pro Tag. Dieser wird aus deiner körperlichen Aktivität und deinem Gewichtsverlauf berechnet (Energiebilanz). Er passt sich automatisch an, wenn sich deine Aktivität verändert.",
    icon: "cpu",
  },

  // ── Mind ─────────────────────────────────────────────────────────────────
  breathwork: {
    id: "breathwork",
    title: "Breathwork",
    body: "Geführte Atemübungen wie Box-Breathing (4-4-4-4) oder das 4-7-8-Protokoll aktivieren den parasympathischen Teil deines Nervensystems. Das senkt Stress, verbessert die HRV und kann den Schlaf fördern — messbar im Mind-Pillar.",
    icon: "wind",
  },
  burnout_risk: {
    id: "burnout_risk",
    title: "Burnout-Risiko",
    body: "FoodLoop berechnet dein Burnout-Risiko aus Stress, Stimmung, Fokus und der Konsistenz deiner Mind-Protokolle über 28 Tage. Es ist kein medizinisches Urteil, sondern ein Frühwarnsignal für mentale Erschöpfung — mit konkreten Empfehlungen.",
    icon: "battery",
  },

  // ── Digital Twin ─────────────────────────────────────────────────────────
  digital_twin: {
    id: "digital_twin",
    title: "Digitaler Zwilling",
    body: "Dein Digitaler Zwilling ist ein datengetriebenes Modell deiner Gesundheit. Er erkennt pillarübergreifende Muster (z. B. schlechter Schlaf → niedrigere Leistung), berechnet Szenarien und lernt mit der Zeit. Er visualisiert nur — er berechnet deinen Score nie neu.",
    icon: "user",
  },
  loopy: {
    id: "loopy",
    title: "Loopy (dein Zwillings-KI)",
    body: "Loopy ist die Lernschicht deines Digitalen Zwillings. Er erkennt wiederkehrende Muster in deinen Daten (z. B. 'Montag nach intensivem Wochenende') und gewinnt mit der Zeit an Konfidenz. Seine Erkenntnisse tauchen im Zwilling-Tab auf.",
    icon: "cpu",
  },

  // ── Tour Steps ────────────────────────────────────────────────────────────
  "tour:home": {
    id: "tour:home",
    title: "Willkommen bei FoodLoop",
    body: "Hier siehst du deinen täglichen Biologischen Score, die wichtigste Aktion für heute und einen Überblick aller vier Säulen. Tippe auf den Score für Details — oder frage direkt den AI Coach.",
    icon: "home",
  },
  "tour:twin": {
    id: "tour:twin",
    title: "Dein Digitaler Zwilling",
    body: "Loopy lernt deine Muster und erklärt, was sich in deinen Gesundheitsdaten verändert. Hier siehst du pillarübergreifende Zusammenhänge, Szenarien und Loopys Gedächtnis — alles lokal auf deinem Gerät.",
    icon: "user",
  },
  "tour:pillars": {
    id: "tour:pillars",
    title: "Deine vier Säulen",
    body: "Recover, Move, Fuel und Mind bilden zusammen deinen Biologischen Score. Tippe auf eine Säule für Details, Verlauf und heute empfohlene Protokolle.",
    icon: "grid",
  },
  "tour:coach": {
    id: "tour:coach",
    title: "Dein AI Coach",
    body: "Der Coach erklärt deinen Score, beantwortet Fragen zu deinen Daten und schlägt nächste Schritte vor. Er berechnet deinen Score nie neu — er erklärt ihn nur. Du kannst den Coach-Modus wechseln (z. B. Rehab, Longevity).",
    icon: "message-circle",
  },
  "tour:discover": {
    id: "tour:discover",
    title: "Community & Partner",
    body: "Entdecke Partner-Studios, Events, deine Freunde und die FoodLoop Community an einem Ort. Loop Match schlägt dir Studios vor, die heute zu deiner schwächsten Säule passen — Erholung, Kraft oder Mobilität.",
    icon: "users",
  },
  "tour:loop": {
    id: "tour:loop",
    title: "Loop — dein Shop",
    body: "Hier findest du evidenzbasierte Produkte und Empfehlungen, die zu deinem aktuellen Score passen. Jedes Produkt zeigt seine Evidenzstufe und eine kostenlose Alternative.",
    icon: "layers",
  },
  "tour:profile": {
    id: "tour:profile",
    title: "Profil & Einstellungen",
    body: "Verwalte dein Profil, Datenschutz-Einstellungen (Consent) und Verbindungen. Hier kannst du auch die geführte Einführung jederzeit neu starten.",
    icon: "user",
  },

  // ── Recap ─────────────────────────────────────────────────────────────────
  "recap:first_score": {
    id: "recap:first_score",
    title: "So liest du deinen Score",
    body: "Dein Biologischer Score fasst Recover, Move, Fuel und Mind zusammen. Die limitierende Säule zieht den Gesamtscore am stärksten. Tippe auf den Score für Details — oder frage den Coach, was du als Erstes angehen solltest.",
    icon: "activity",
  },
};

/** Alle Tour-Schritt-IDs (Tab-Marks + Recap) — für Merge-Defaults */
export const ALL_GUIDANCE_IDS: string[] = [
  "tour:home",
  "tour:twin",
  "tour:pillars",
  "tour:coach",
  "tour:discover",
  "tour:loop",
  "tour:profile",
  "recap:first_score",
];

export function getGlossaryEntry(id: string): GlossaryEntry | undefined {
  return GLOSSARY[id];
}
