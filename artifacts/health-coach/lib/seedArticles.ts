/**
 * Seed articles for demo / offline fallback.
 *
 * These 3 pre-defined articles are shown when the API is unreachable or no
 * AI-generated article exists yet for today. They rotate deterministically by
 * day-of-week so the user sees a different article each day even without a backend.
 */

export interface SeedArticle {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  readingTimeMin: number;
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
  status: "published";
}

export const SEED_ARTICLES: SeedArticle[] = [
  {
    id: "seed-hrv-01",
    date: new Date().toISOString().split("T")[0] as string,
    title: "HRV verstehen: Was dein Nervensystem dir täglich sagt",
    subtitle: "Der unterschätzte Marker für Stress, Erholung und Trainingsbereitschaft",
    category: "Regeneration",
    tags: ["HRV", "Nervensystem", "Erholung", "Biomarker"],
    readingTimeMin: 5,
    teaser:
      "Die Herzratenvariabilität (HRV) ist einer der sensitivsten Indikatoren für dein autonomes Nervensystem — und damit ein Spiegel deiner tatsächlichen Erholung.",
    intro:
      "Dein Herz schlägt nicht wie ein Metronom. Zwischen zwei Herzschlägen variiert der Abstand leicht — mal etwas länger, mal kürzer. Diese Variation ist kein Fehler, sondern ein Gesundheitsmerkmal: Je höher deine Herzratenvariabilität (HRV), desto besser kann dein Körper zwischen Aktivierung und Erholung pendeln. Athleten wissen das schon lange; neuere Wearables haben diesen Marker für jeden zugänglich gemacht.",
    body:
      "Das autonome Nervensystem hat zwei Äste: den Sympathikus (Gas) und den Parasympathikus (Bremse). Bei hoher HRV dominiert der Parasympathikus — dein Körper ist erholt, anpassungsfähig und bereit für Belastung. Bei niedriger HRV überwiegt der Sympathikus: Stress, schlechter Schlaf oder Übertraining haben das System belastet.\n\nWichtig: HRV ist absolut gesehen wenig aussagekräftig. Entscheidend ist die Abweichung von deiner persönlichen Baseline. Eine HRV von 45 ms kann für eine Person ausgezeichnet sein und für eine andere niedrig.\n\nEinflussfaktoren auf deine HRV:\n• Schlaf — die stärkste Variable. Bereits eine Nacht schlechter Schlaf senkt die HRV messbar.\n• Alkohol — bereits 1–2 Gläser reduzieren die nächtliche HRV.\n• Training — Intensität erhöht die Last; Erholung braucht Zeit.\n• Atemübungen — langsames Ausatmen (4-7-8 oder Box-Breathing) hebt die HRV akut.\n• Hydration und Ernährungstiming — Spätessen und Dehydration belasten das System.",
    foodloopRelevance:
      "FoodLoop zeigt dir täglich deine HRV und vergleicht sie mit deiner persönlichen 30-Tage-Baseline. Liegt sie darunter, gewichtet der Recover-Pillar die Erholungsmetriken stärker und dein täglicher Plan empfiehlt weniger Intensität — nicht weil eine Zahl schlecht aussieht, sondern weil dein Nervensystem Erholung signalisiert.",
    dailyAction:
      "Mach heute Abend 5 Minuten Box-Breathing (4 Sekunden ein, 4 halten, 4 aus, 4 halten) direkt vor dem Schlafen. Miss morgen früh deine HRV — viele Menschen sehen nach dieser einfachen Maßnahme bereits eine leichte Verbesserung.",
    summaryTakeaways: [
      "HRV misst die Anpassungsfähigkeit deines autonomen Nervensystems — hohe HRV bedeutet bessere Erholungsfähigkeit.",
      "Deine persönliche Baseline, nicht absolute Zahlen, ist der relevante Maßstab.",
      "Schlaf ist der mächtigste HRV-Hebel; Atemübungen können sie kurzfristig erhöhen.",
    ],
    quizQuestion: "Was ist der wichtigste Vergleichswert für deine HRV?",
    quizAnswers: [
      "Der WHO-Richtwert für dein Alter",
      "Deine eigene persönliche Baseline",
      "Der Durchschnittswert anderer Nutzer der App",
    ],
    correctAnswerIndex: 1,
    personalizationReason: "Seed-Artikel: HRV-Grundlagen für Recover-Pillar-Fokus",
    status: "published",
  },
  {
    id: "seed-cortisol-02",
    date: new Date().toISOString().split("T")[0] as string,
    title: "Cortisol: Freund oder Feind? Die Wahrheit über das Stresshormon",
    subtitle: "Wie chronischer Stress deine Erholung, deinen Schlaf und deinen Fokus sabotiert",
    category: "Stress",
    tags: ["Cortisol", "Stress", "Hormone", "Schlaf", "Fokus"],
    readingTimeMin: 4,
    teaser:
      "Cortisol hat einen schlechten Ruf — zu Unrecht. Das Problem ist nicht das Hormon selbst, sondern ein Spiegel, der nie sinkt.",
    intro:
      "Cortisol ist das primäre Stresshormon des Körpers — und ein evolutionäres Meisterwerk. Es mobilisiert Energie, schärft die Aufmerksamkeit und bereitet Muskeln auf Aktion vor. Morgens erreicht Cortisol seinen Tageshöchststand (der sogenannte Cortisol-Aufwachresponse), was dich wach und leistungsbereit macht. Das Problem entsteht, wenn der Spiegel abends nicht sinkt — oder chronisch erhöht bleibt.",
    body:
      "Akuter Stress ist gesund und normal. Chronisch hoher Cortisolspiegel ist es nicht. Die Folgen:\n\n• Schlafstörungen: Cortisol und Melatonin sind Gegenspieler. Hoher abendlicher Cortisol verhindert das Einschlafen und verschlechtert die Schlafarchitektur.\n• Immunsuppression: Langfristig schwächt erhöhtes Cortisol das Immunsystem.\n• Kognitive Einschränkungen: Chronischer Stress verkleinert nachweislich den Hippocampus (Gedächtnis und Lernen).\n• Muskelabbau: Cortisol ist katabol — es kann bei dauerhafter Erhöhung den Muskelaufbau hemmen.\n• Bauchfett: Cortisol fördert die Fetteinlagerung besonders im Bauchbereich.\n\nWas deinen Cortisolspiegel senkt:\n• Regelmäßiger, ausreichender Schlaf\n• Zone-2-Ausdauertraining (lockeres Joggen, Radfahren)\n• Atemprotokolle (4-7-8, Box-Breathing)\n• Naturaufenthalte — bereits 20 Minuten in der Natur senken Cortisol messbar\n• Soziale Verbindung und Lachen",
    foodloopRelevance:
      "Dein Stress-Wert im Check-in fließt direkt in den Mind-Pillar ein. Hoher Stress über mehrere Tage signalisiert FoodLoop, die Trainingsintensität zu reduzieren und mehr Regenerationsmaßnahmen vorzuschlagen — weil ein hoher Cortisolspiegel die Erholung nach dem Training verlängert.",
    dailyAction:
      "Plane heute eine 10-minütige Naturpause ohne Handy — ein Spaziergang im Park oder einfach draußen sitzen reicht. Das ist keine Wellness-Empfehlung, sondern evidenzbasierte Stressregulation.",
    summaryTakeaways: [
      "Cortisol ist kein Feind — sein morgendlicher Peak macht dich leistungsbereit. Chronisch hoher Spiegel ist das Problem.",
      "Abendliches Cortisol verhindert Einschlafen und schlechtert die Schlafarchitektur.",
      "Zone-2-Training, Atemprotokolle und Naturaufenthalte sind die effektivsten evidenzbasierten Cortisol-Senker.",
    ],
    quizQuestion: "Wann erreicht Cortisol seinen Tageshöchstwert?",
    quizAnswers: [
      "Gegen Mitternacht, wenn der Körper sich erholt",
      "Am frühen Morgen kurz nach dem Aufwachen",
      "Am frühen Nachmittag nach dem Mittagessen",
    ],
    correctAnswerIndex: 1,
    personalizationReason: "Seed-Artikel: Cortisol-Grundlagen für Stress/Mind-Fokus",
    status: "published",
  },
  {
    id: "seed-sleep-muscle-03",
    date: new Date().toISOString().split("T")[0] as string,
    title: "Schlaf & Muskelwachstum: Warum du im Bett stärker wirst",
    subtitle: "Die unterschätzte Rolle des Tiefschlafs für Hypertrophie, Regeneration und Kraft",
    category: "Schlaf",
    tags: ["Schlaf", "Muskelwachstum", "Hypertrophie", "Regeneration", "Krafttraining"],
    readingTimeMin: 5,
    teaser:
      "Krafttraining setzt den Reiz — Schlaf ist die Antwort. Wer wenig schläft, verschenkt einen Großteil seiner Trainingsarbeit.",
    intro:
      "Das Fitnessstudio ist der Ort, an dem du deinen Muskeln sagst, was sie werden sollen. Das Schlafzimmer ist der Ort, an dem es tatsächlich passiert. Muskelprotein wird primär nachts synthetisiert, angetrieben von Wachstumshormon (HGH), das fast ausschließlich im Tiefschlaf ausgeschüttet wird. Schlechter Schlaf bedeutet weniger HGH — und damit weniger Anpassung.",
    body:
      "Was im Tiefschlaf passiert:\n\n• Wachstumshormon-Ausschüttung: Der Körper schüttet bis zu 75 % des täglichen HGH im ersten Tiefschlafzyklus aus (ca. 90 Minuten nach dem Einschlafen).\n• Muskelproteinsynthese: Aminosäuren aus deiner Ernährung werden nachts in Muskelprotein eingebaut.\n• Gewebereparatur: Mikrorisse in Muskelfasern (entstehen durch Training) heilen primär im Schlaf.\n• Testosteron-Regulierung: Schlechter Schlaf senkt den Testosteronspiegel — relevant für Kraft und Körperzusammensetzung.\n• Glycogen-Auffüllung: Muskelglycogen wird nachts effizient wiederhergestellt.\n\nWas die Forschung zeigt: Athleten, die 10 Stunden schliefen, verbesserten ihre Sprint- und Reaktionszeiten signifikant. Wer 6 Stunden schläft, verliert etwa doppelt so viel Muskelmasse beim Kaloriendefizit wie mit 8 Stunden. Schlechter Schlaf erhöht das Verletzungsrisiko bei Sportlern messbar.\n\nPraktisch bedeutet das: Du kannst perfekt trainieren und optimal essen — und trotzdem suboptimale Ergebnisse erzielen, wenn du deinen Schlaf vernachlässigst.",
    foodloopRelevance:
      "FoodLoop wertet Schlafdauer und -effizienz als primäre Inputs des Recover-Pillars. Unterschreitet deine Schlafdauer über mehrere Tage die individuell berechnete Zielgröße, signalisiert dir der tägliche Plan, das Training zu reduzieren — weil du damit mehr Kraft aufbaust als mit zusätzlichem Training auf Basis von Schlafschuld.",
    dailyAction:
      "Lege heute Abend eine feste Schlafenszeit fest und stell dein Handy 45 Minuten vorher weg. Eine Nacht mehr Schlaf ist das effektivste Supplement, das du kaufen kannst — und es ist kostenlos.",
    summaryTakeaways: [
      "Wachstumshormon (HGH) wird primär im Tiefschlaf ausgeschüttet — das ist der Zeitpunkt, an dem Muskeln tatsächlich wachsen.",
      "6 Stunden Schlaf führt bei Kaloriendefizit zu doppelt so viel Muskelabbau wie 8 Stunden.",
      "Schlaf ist kein Lifestyle-Faktor, sondern ein trainingsrelevanter Leistungshebel.",
    ],
    quizQuestion: "Wann wird der Großteil des täglichen Wachstumshormons (HGH) ausgeschüttet?",
    quizAnswers: [
      "Direkt nach dem Training im Fitnessstudio",
      "Im ersten Tiefschlafzyklus etwa 90 Minuten nach dem Einschlafen",
      "Gleichmäßig über den Tag verteilt",
    ],
    correctAnswerIndex: 1,
    personalizationReason: "Seed-Artikel: Schlaf & Muskelwachstum für Recover/Move-Fokus",
    status: "published",
  },
];

/**
 * Returns the seed article that best matches today's date.
 * Rotates deterministically so the user sees a different seed on each day.
 */
export function getTodaySeedArticle(): SeedArticle {
  const today = new Date().toISOString().split("T")[0] as string;
  const dayOfYear = Math.floor(
    (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000,
  );
  const article = SEED_ARTICLES[dayOfYear % SEED_ARTICLES.length]!;
  return { ...article, date: today };
}
