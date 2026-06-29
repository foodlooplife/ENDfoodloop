/**
 * Server-side seed articles — used when the AI generator is unavailable.
 * Mirrors the structure stored in the articles table.
 */

export const SEED_ARTICLES_JSON = [
  {
    title: "HRV verstehen: Was dein Nervensystem dir täglich sagt",
    subtitle: "Der unterschätzte Marker für Stress, Erholung und Trainingsbereitschaft",
    category: "Regeneration",
    tags: ["HRV", "Nervensystem", "Erholung"],
    readingTimeMin: 5,
    teaser:
      "Die Herzratenvariabilität (HRV) ist einer der sensitivsten Indikatoren für dein autonomes Nervensystem — und damit ein Spiegel deiner tatsächlichen Erholung.",
    intro:
      "Dein Herz schlägt nicht wie ein Metronom. Zwischen zwei Herzschlägen variiert der Abstand leicht. Diese Variation ist kein Fehler, sondern ein Gesundheitsmerkmal: Je höher deine Herzratenvariabilität (HRV), desto besser kann dein Körper zwischen Aktivierung und Erholung pendeln.",
    body:
      "Das autonome Nervensystem hat zwei Äste: den Sympathikus (Gas) und den Parasympathikus (Bremse). Bei hoher HRV dominiert der Parasympathikus — dein Körper ist erholt und bereit für Belastung. Bei niedriger HRV überwiegt der Sympathikus.\n\nWichtig: HRV ist absolut gesehen wenig aussagekräftig. Entscheidend ist die Abweichung von deiner persönlichen Baseline.\n\nEinflussfaktoren auf deine HRV:\n• Schlaf — die stärkste Variable. Bereits eine Nacht schlechter Schlaf senkt die HRV messbar.\n• Alkohol — bereits 1–2 Gläser reduzieren die nächtliche HRV.\n• Training — Intensität erhöht die Last; Erholung braucht Zeit.\n• Atemübungen — langsames Ausatmen hebt die HRV akut.",
    foodloopRelevance:
      "FoodLoop zeigt dir täglich deine HRV und vergleicht sie mit deiner persönlichen 30-Tage-Baseline. Liegt sie darunter, gewichtet der Recover-Pillar die Erholungsmetriken stärker.",
    dailyAction:
      "Mach heute Abend 5 Minuten Box-Breathing direkt vor dem Schlafen. Miss morgen früh deine HRV.",
    summaryTakeaways: [
      "HRV misst die Anpassungsfähigkeit deines autonomen Nervensystems.",
      "Deine persönliche Baseline, nicht absolute Zahlen, ist der relevante Maßstab.",
      "Schlaf ist der mächtigste HRV-Hebel; Atemübungen können sie kurzfristig erhöhen.",
    ],
    quizQuestion: "Was ist der wichtigste Vergleichswert für deine HRV?",
    quizAnswers: [
      "Der WHO-Richtwert für dein Alter",
      "Deine eigene persönliche Baseline",
      "Der Durchschnittswert anderer Nutzer",
    ],
    correctAnswerIndex: 1,
    personalizationReason: "Seed: HRV-Grundlagen",
    status: "published" as const,
  },
  {
    title: "Cortisol: Freund oder Feind? Die Wahrheit über das Stresshormon",
    subtitle: "Wie chronischer Stress deine Erholung und deinen Fokus sabotiert",
    category: "Stress",
    tags: ["Cortisol", "Stress", "Hormone"],
    readingTimeMin: 4,
    teaser:
      "Cortisol hat einen schlechten Ruf — zu Unrecht. Das Problem ist nicht das Hormon selbst, sondern ein Spiegel, der nie sinkt.",
    intro:
      "Cortisol ist das primäre Stresshormon des Körpers — und ein evolutionäres Meisterwerk. Es mobilisiert Energie, schärft die Aufmerksamkeit und bereitet Muskeln auf Aktion vor. Das Problem entsteht, wenn der Spiegel abends nicht sinkt.",
    body:
      "Akuter Stress ist gesund und normal. Chronisch hoher Cortisolspiegel ist es nicht. Die Folgen:\n\n• Schlafstörungen: Cortisol und Melatonin sind Gegenspieler. Hoher abendlicher Cortisol verhindert das Einschlafen.\n• Kognitive Einschränkungen: Chronischer Stress kann die Gedächtnisleistung beeinträchtigen.\n• Bauchfett: Cortisol fördert die Fetteinlagerung besonders im Bauchbereich.\n\nWas deinen Cortisolspiegel senkt:\n• Regelmäßiger, ausreichender Schlaf\n• Zone-2-Ausdauertraining\n• Atemprotokolle\n• Naturaufenthalte — bereits 20 Minuten in der Natur senken Cortisol messbar",
    foodloopRelevance:
      "Dein Stress-Wert im Check-in fließt direkt in den Mind-Pillar ein. Hoher Stress signalisiert FoodLoop, die Trainingsintensität zu reduzieren.",
    dailyAction:
      "Plane heute eine 10-minütige Naturpause ohne Handy — ein Spaziergang reicht.",
    summaryTakeaways: [
      "Cortisol ist kein Feind — sein morgendlicher Peak macht dich leistungsbereit.",
      "Abendliches Cortisol verhindert Einschlafen und verschlechtert die Schlafarchitektur.",
      "Zone-2-Training und Atemprotokolle sind evidenzbasierte Cortisol-Senker.",
    ],
    quizQuestion: "Wann erreicht Cortisol seinen Tageshöchstwert?",
    quizAnswers: [
      "Gegen Mitternacht",
      "Am frühen Morgen kurz nach dem Aufwachen",
      "Am frühen Nachmittag",
    ],
    correctAnswerIndex: 1,
    personalizationReason: "Seed: Cortisol-Grundlagen",
    status: "published" as const,
  },
  {
    title: "Schlaf & Muskelwachstum: Warum du im Bett stärker wirst",
    subtitle: "Die unterschätzte Rolle des Tiefschlafs für Hypertrophie und Regeneration",
    category: "Schlaf",
    tags: ["Schlaf", "Muskelwachstum", "Regeneration"],
    readingTimeMin: 5,
    teaser:
      "Krafttraining setzt den Reiz — Schlaf ist die Antwort. Wer wenig schläft, verschenkt einen Großteil seiner Trainingsarbeit.",
    intro:
      "Das Fitnessstudio ist der Ort, an dem du deinen Muskeln sagst, was sie werden sollen. Das Schlafzimmer ist der Ort, an dem es tatsächlich passiert. Muskelprotein wird primär nachts synthetisiert, angetrieben von Wachstumshormon (HGH).",
    body:
      "Was im Tiefschlaf passiert:\n\n• Wachstumshormon-Ausschüttung: Der Körper schüttet bis zu 75 % des täglichen HGH im ersten Tiefschlafzyklus aus.\n• Muskelproteinsynthese: Aminosäuren aus deiner Ernährung werden nachts in Muskelprotein eingebaut.\n• Gewebereparatur: Mikrorisse in Muskelfasern heilen primär im Schlaf.\n\nPraktisch bedeutet das: Du kannst perfekt trainieren und optimal essen — und trotzdem suboptimale Ergebnisse erzielen, wenn du deinen Schlaf vernachlässigst.",
    foodloopRelevance:
      "FoodLoop wertet Schlafdauer und -effizienz als primäre Inputs des Recover-Pillars. Unterschreitet deine Schlafdauer die Zielgröße, empfiehlt der Plan weniger Training — weil du damit mehr Kraft aufbaust als mit zusätzlichem Training auf Basis von Schlafschuld.",
    dailyAction:
      "Lege heute Abend eine feste Schlafenszeit fest und stell dein Handy 45 Minuten vorher weg.",
    summaryTakeaways: [
      "HGH wird primär im ersten Tiefschlafzyklus ausgeschüttet — hier wachsen Muskeln.",
      "Schlechter Schlaf verdoppelt den Muskelverlust bei Kaloriendefizit.",
      "Schlaf ist kein Lifestyle-Faktor, sondern ein trainingsrelevanter Leistungshebel.",
    ],
    quizQuestion: "Wann wird der Großteil des täglichen Wachstumshormons (HGH) ausgeschüttet?",
    quizAnswers: [
      "Direkt nach dem Training",
      "Im ersten Tiefschlafzyklus etwa 90 Minuten nach dem Einschlafen",
      "Gleichmäßig über den Tag verteilt",
    ],
    correctAnswerIndex: 1,
    personalizationReason: "Seed: Schlaf & Muskelwachstum",
    status: "published" as const,
  },
] as const;
