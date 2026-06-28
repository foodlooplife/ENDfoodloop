// FoodLoop internal exercise library — deterministic, hand-authored demo data.
// Every entry carries `source: "internal"`; providers can expose other sources
// later without changing callers. No external integration is involved.

import { Exercise } from "../types";

const E = (
  id: string,
  name: string,
  pillar: Exercise["pillar"],
  category: Exercise["category"],
  difficulty: Exercise["difficulty"],
  muscleGroups: string[],
  equipment: string[],
  loadPerSet: number,
  goalTags: string[],
  instructions: string[],
  contraindications: string[],
): Exercise => ({
  id,
  name,
  pillar,
  category,
  difficulty,
  muscleGroups,
  equipment,
  loadPerSet,
  goalTags,
  instructions,
  contraindications,
  source: "internal",
});

export const EXERCISE_LIBRARY: Exercise[] = [
  // ---------- MOVE · Kraft ----------
  E("ex-back-squat", "Kniebeuge (Langhantel)", "move", "strength", "Fortgeschritten", ["Quadrizeps", "Gesäß", "Rumpf"], ["Langhantel", "Rack"], 9, ["kraft", "beine", "ganzkörper"], ["Hantel auf dem oberen Rücken ablegen.", "Hüfte und Knie kontrolliert beugen.", "Bis Oberschenkel parallel absenken, dann explosiv strecken."], ["Akute Knie- oder Rückenverletzung"]),
  E("ex-front-squat", "Frontkniebeuge", "move", "strength", "Athlet", ["Quadrizeps", "Rumpf"], ["Langhantel", "Rack"], 9, ["kraft", "beine", "rumpf"], ["Hantel vorne auf den Schultern racken.", "Ellbogen hoch, Rumpf aufrecht.", "Tief beugen und kontrolliert strecken."], ["Handgelenksbeschwerden"]),
  E("ex-deadlift", "Kreuzheben", "move", "strength", "Athlet", ["Rückenstrecker", "Gesäß", "Hamstrings"], ["Langhantel"], 11, ["kraft", "ganzkörper", "hüfte"], ["Schienbein nah an der Stange.", "Neutraler Rücken, Brust raus.", "Über Hüfte und Beine hochdrücken."], ["Bandscheibenvorfall", "Akuter Rückenschmerz"]),
  E("ex-rdl", "Rumänisches Kreuzheben", "move", "strength", "Fortgeschritten", ["Hamstrings", "Gesäß"], ["Langhantel"], 8, ["kraft", "hüfte", "hamstrings"], ["Leichte Kniebeugung halten.", "Hüfte nach hinten schieben.", "Hantel an den Beinen entlang senken."], ["Akute Hamstring-Verletzung"]),
  E("ex-hip-thrust", "Hip Thrust", "move", "strength", "Fortgeschritten", ["Gesäß", "Hamstrings"], ["Langhantel", "Bank"], 7, ["kraft", "gesäß", "hüfte"], ["Oberer Rücken auf der Bank.", "Hantel über der Hüfte.", "Hüfte voll strecken, oben kurz halten."], []),
  E("ex-bench-press", "Bankdrücken", "move", "strength", "Fortgeschritten", ["Brust", "Trizeps", "Schultern"], ["Langhantel", "Bank"], 8, ["kraft", "oberkörper", "druck"], ["Schulterblätter zusammenziehen.", "Hantel zur Brust senken.", "Kontrolliert nach oben drücken."], ["Schulterimpingement"]),
  E("ex-ohp", "Überkopfdrücken", "move", "strength", "Fortgeschritten", ["Schultern", "Trizeps", "Rumpf"], ["Langhantel"], 7, ["kraft", "schultern", "druck"], ["Hantel auf Schlüsselbeinhöhe.", "Rumpf fest, Gesäß angespannt.", "Gerade über den Kopf drücken."], ["Schulterinstabilität"]),
  E("ex-bent-row", "Langhantelrudern", "move", "strength", "Fortgeschritten", ["Rücken", "Bizeps"], ["Langhantel"], 7, ["kraft", "rücken", "zug"], ["Hüfte beugen, Rücken neutral.", "Hantel zum Bauchnabel ziehen.", "Schulterblätter zusammenführen."], ["Akuter unterer Rückenschmerz"]),
  E("ex-pullup", "Klimmzug", "move", "strength", "Athlet", ["Latissimus", "Bizeps"], ["Klimmzugstange"], 7, ["kraft", "rücken", "zug", "körpergewicht"], ["Schulterbreiter Griff.", "Brust zur Stange ziehen.", "Kontrolliert absenken."], []),
  E("ex-lat-pulldown", "Latzug", "move", "strength", "Einsteiger", ["Latissimus", "Bizeps"], ["Kabelzug"], 6, ["kraft", "rücken", "zug"], ["Griff schulterbreit fassen.", "Stange zur oberen Brust ziehen.", "Langsam zurückführen."], []),
  E("ex-pushup", "Liegestütz", "move", "strength", "Einsteiger", ["Brust", "Trizeps", "Rumpf"], [], 4, ["kraft", "körpergewicht", "druck"], ["Hände schulterbreit.", "Körper in einer Linie.", "Brust zum Boden senken und drücken."], []),
  E("ex-lunge", "Ausfallschritt", "move", "strength", "Einsteiger", ["Quadrizeps", "Gesäß"], ["Kurzhanteln"], 5, ["kraft", "beine", "balance"], ["Großer Schritt nach vorn.", "Hinteres Knie Richtung Boden.", "Über die Ferse hochdrücken."], ["Akute Knieverletzung"]),
  E("ex-split-squat", "Bulgarian Split Squat", "move", "strength", "Fortgeschritten", ["Quadrizeps", "Gesäß"], ["Kurzhanteln", "Bank"], 6, ["kraft", "beine", "balance"], ["Hinterer Fuß auf der Bank.", "Vorderes Bein tief beugen.", "Kontrolliert hochdrücken."], ["Knieinstabilität"]),
  E("ex-goblet-squat", "Goblet Squat", "move", "strength", "Einsteiger", ["Quadrizeps", "Gesäß", "Rumpf"], ["Kurzhantel"], 5, ["kraft", "beine", "einstieg"], ["Kurzhantel vor der Brust halten.", "Tief und aufrecht beugen.", "Über die Fersen strecken."], []),
  E("ex-db-row", "Kurzhantelrudern einarmig", "move", "strength", "Einsteiger", ["Rücken", "Bizeps"], ["Kurzhantel", "Bank"], 5, ["kraft", "rücken", "zug"], ["Eine Hand auf der Bank.", "Hantel zur Hüfte ziehen.", "Schulterblatt zurückführen."], []),
  E("ex-incline-press", "Schrägbankdrücken", "move", "strength", "Fortgeschritten", ["Obere Brust", "Schultern"], ["Kurzhanteln", "Schrägbank"], 7, ["kraft", "oberkörper", "druck"], ["Bank auf 30° stellen.", "Hanteln zur oberen Brust senken.", "Nach oben zusammenführen."], ["Schulterimpingement"]),
  E("ex-db-shoulder-press", "Schulterdrücken Kurzhantel", "move", "strength", "Einsteiger", ["Schultern", "Trizeps"], ["Kurzhanteln"], 6, ["kraft", "schultern", "druck"], ["Hanteln auf Ohrhöhe.", "Über den Kopf drücken.", "Kontrolliert senken."], []),
  E("ex-romanian-kb-swing", "Kettlebell Swing", "move", "strength", "Fortgeschritten", ["Gesäß", "Hamstrings", "Rumpf"], ["Kettlebell"], 7, ["kraft", "kondition", "hüfte"], ["Hüfte explosiv nach vorn schwingen.", "Kettlebell auf Brusthöhe pendeln.", "Rücken neutral halten."], ["Akuter Rückenschmerz"]),
  E("ex-farmer-carry", "Farmer's Carry", "move", "strength", "Einsteiger", ["Griff", "Rumpf", "Trapez"], ["Kurzhanteln"], 5, ["kraft", "rumpf", "griff"], ["Schwere Hanteln greifen.", "Aufrecht und stabil gehen.", "Schultern zurück, Rumpf fest."], []),
  E("ex-calf-raise", "Wadenheben", "move", "strength", "Einsteiger", ["Waden"], ["Kurzhanteln"], 3, ["kraft", "waden", "prävention"], ["Auf den Fußballen drücken.", "Oben kurz halten.", "Langsam absenken."], []),
  E("ex-step-up", "Step-Up", "move", "strength", "Einsteiger", ["Quadrizeps", "Gesäß"], ["Kurzhanteln", "Box"], 5, ["kraft", "beine", "balance"], ["Auf die Box steigen.", "Über das vordere Bein hochdrücken.", "Kontrolliert absteigen."], []),

  // ---------- MOVE · Laufen ----------
  E("ex-easy-run", "Lockerer Dauerlauf", "move", "running", "Einsteiger", ["Beine", "Herz-Kreislauf"], [], 6, ["ausdauer", "zone2", "regeneration"], ["Im Plauderton laufen.", "Zone 2 halten.", "Locker und entspannt."], []),
  E("ex-tempo-run", "Tempolauf", "move", "running", "Fortgeschritten", ["Beine", "Herz-Kreislauf"], [], 10, ["ausdauer", "schwelle", "tempo"], ["Nach Einlaufen ins Schwellentempo.", "Kontrolliert hart laufen.", "Mit Auslaufen abschließen."], ["Erhöhter Ruhepuls"]),
  E("ex-intervals", "Intervalltraining", "move", "running", "Athlet", ["Beine", "Herz-Kreislauf"], [], 12, ["ausdauer", "vo2max", "intervall"], ["Gründlich aufwärmen.", "Harte Intervalle mit Trabpausen.", "Auslaufen nicht vergessen."], ["Verletzungsrisiko hoch", "Erhöhter Ruhepuls"]),
  E("ex-long-run", "Langer Lauf", "move", "running", "Fortgeschritten", ["Beine", "Herz-Kreislauf"], [], 11, ["ausdauer", "grundlage", "distanz"], ["Gleichmäßiges, lockeres Tempo.", "Verpflegung mitnehmen.", "Distanz über Tempo stellen."], []),
  E("ex-hill-sprints", "Bergsprints", "move", "running", "Athlet", ["Beine", "Gesäß"], [], 11, ["schnellkraft", "kraft", "sprint"], ["Kurzer, steiler Anstieg.", "Maximal explosiv hoch.", "Gehend zurück erholen."], ["Akute Beinverletzung"]),
  E("ex-strides", "Steigerungsläufe", "move", "running", "Fortgeschritten", ["Beine"], [], 5, ["technik", "schnelligkeit"], ["Über 80–100 m steigern.", "Sauber und locker.", "Vollständig erholen."], []),
  E("ex-fartlek", "Fahrtspiel", "move", "running", "Fortgeschritten", ["Beine", "Herz-Kreislauf"], [], 9, ["ausdauer", "spielerisch", "tempo"], ["Tempo frei variieren.", "Schnelle und lockere Abschnitte mischen.", "Nach Gefühl steuern."], []),
  E("ex-recovery-jog", "Regenerationslauf", "move", "running", "Einsteiger", ["Beine"], [], 4, ["regeneration", "zone1"], ["Sehr locker traben.", "Kurz halten.", "Bewusst entspannen."], []),

  // ---------- MOVE / RECOVER · Mobility ----------
  E("ex-worlds-greatest", "World's Greatest Stretch", "move", "mobility", "Einsteiger", ["Hüfte", "Brustwirbelsäule"], [], 1, ["mobility", "warmup", "hüfte"], ["Tiefer Ausfallschritt.", "Ellbogen zum Boden.", "Oberkörper aufdrehen."], []),
  E("ex-hip-90-90", "90/90 Hüftrotation", "recover", "mobility", "Einsteiger", ["Hüfte"], [], 1, ["mobility", "hüfte", "rotation"], ["Beide Beine 90° aufstellen.", "Langsam von Seite zu Seite drehen.", "Aufrecht bleiben."], []),
  E("ex-couch-stretch", "Couch Stretch", "recover", "mobility", "Fortgeschritten", ["Hüftbeuger", "Quadrizeps"], [], 1, ["mobility", "hüfte", "dehnen"], ["Hinteres Knie an der Wand.", "Becken aufrichten.", "Position halten und atmen."], ["Akute Knieschmerzen"]),
  E("ex-thoracic-rotation", "Brustwirbelsäulen-Rotation", "recover", "mobility", "Einsteiger", ["Brustwirbelsäule"], [], 1, ["mobility", "rücken", "rotation"], ["Im Vierfüßlerstand.", "Eine Hand an den Kopf.", "Ellbogen zur Decke öffnen."], []),
  E("ex-cat-cow", "Katze-Kuh", "recover", "mobility", "Einsteiger", ["Wirbelsäule"], [], 1, ["mobility", "rücken", "atmung"], ["Im Vierfüßlerstand.", "Rücken abwechselnd runden und strecken.", "Mit dem Atem koordinieren."], []),
  E("ex-ankle-mobility", "Sprunggelenks-Mobilisation", "move", "mobility", "Einsteiger", ["Sprunggelenk"], [], 1, ["mobility", "sprunggelenk", "prävention"], ["Knie über die Zehen schieben.", "Ferse am Boden lassen.", "Sanft wippen."], []),
  E("ex-shoulder-dislocates", "Schulterkreisen mit Band", "move", "mobility", "Einsteiger", ["Schultern"], ["Theraband"], 1, ["mobility", "schultern", "warmup"], ["Band weit greifen.", "Gestreckt über den Kopf führen.", "Langsam zurück."], ["Schulterinstabilität"]),
  E("ex-hip-flexor-stretch", "Hüftbeuger-Dehnung", "recover", "mobility", "Einsteiger", ["Hüftbeuger"], [], 1, ["mobility", "hüfte", "dehnen"], ["Halber Kniestand.", "Becken nach vorn schieben.", "Dehnung halten."], []),
  E("ex-pigeon-pose", "Taube (Pigeon Pose)", "recover", "mobility", "Fortgeschritten", ["Gesäß", "Hüfte"], [], 1, ["mobility", "hüfte", "yoga"], ["Vorderes Bein angewinkelt.", "Hinteres Bein gestreckt.", "Oberkörper ablegen."], ["Knieschmerzen"]),
  E("ex-downward-dog", "Herabschauender Hund", "recover", "mobility", "Einsteiger", ["Hamstrings", "Schultern", "Waden"], [], 1, ["mobility", "yoga", "ganzkörper"], ["Hüfte hoch in ein V.", "Fersen Richtung Boden.", "Rücken lang."], []),

  // ---------- MOVE / RECOVER · Reha & Prävention ----------
  E("ex-foam-roll", "Faszienrollen", "recover", "recovery", "Einsteiger", ["Beine", "Rücken"], ["Faszienrolle"], 1, ["regeneration", "durchblutung"], ["Langsam über die Muskelgruppe rollen.", "An Triggerpunkten verweilen.", "Ruhig atmen."], []),
  E("ex-nordic-curl", "Nordic Hamstring Curl", "move", "recovery", "Athlet", ["Hamstrings"], [], 6, ["prävention", "exzentrik", "hamstrings"], ["Knie fixieren lassen.", "Langsam nach vorn absenken.", "Mit Händen abfangen."], ["Akute Hamstring-Verletzung"]),
  E("ex-band-walk", "Band-Walks (Monster Walk)", "move", "recovery", "Einsteiger", ["Gesäß", "Abduktoren"], ["Theraband"], 3, ["prävention", "gesäß", "stabilität"], ["Band um die Knie.", "In leichter Kniebeuge seitlich gehen.", "Spannung halten."], []),
  E("ex-dead-bug", "Dead Bug", "move", "recovery", "Einsteiger", ["Rumpf"], [], 2, ["rumpf", "stabilität", "rücken"], ["Auf dem Rücken, Arme und Beine angehoben.", "Gegenüberliegend ausstrecken.", "Unteren Rücken am Boden lassen."], []),
  E("ex-bird-dog", "Bird Dog", "move", "recovery", "Einsteiger", ["Rumpf", "Rückenstrecker"], [], 2, ["rumpf", "stabilität", "rücken"], ["Im Vierfüßlerstand.", "Gegenüberliegend Arm/Bein strecken.", "Becken stabil halten."], []),
  E("ex-glute-bridge", "Glute Bridge", "move", "recovery", "Einsteiger", ["Gesäß", "Hamstrings"], [], 3, ["gesäß", "aktivierung", "rücken"], ["Auf dem Rücken, Füße aufgestellt.", "Hüfte nach oben drücken.", "Oben anspannen."], []),
  E("ex-plank", "Unterarmstütz (Plank)", "move", "recovery", "Einsteiger", ["Rumpf"], [], 3, ["rumpf", "stabilität", "körpergewicht"], ["Unterarme schulterbreit.", "Körper in einer Linie.", "Bauch und Gesäß anspannen."], []),
  E("ex-side-plank", "Seitstütz", "move", "recovery", "Fortgeschritten", ["Seitlicher Rumpf"], [], 3, ["rumpf", "stabilität", "seitlich"], ["Auf einen Unterarm stützen.", "Hüfte anheben.", "Körper gerade halten."], []),
  E("ex-pallof-press", "Pallof Press", "move", "recovery", "Fortgeschritten", ["Rumpf"], ["Kabelzug", "Theraband"], 3, ["rumpf", "anti-rotation"], ["Seitlich zum Zug stehen.", "Griff vor der Brust wegdrücken.", "Rotation widerstehen."], []),
  E("ex-tibialis-raise", "Tibialis Raise", "move", "recovery", "Einsteiger", ["Schienbein"], [], 2, ["prävention", "schienbein", "laufen"], ["Mit Rücken an der Wand.", "Fußspitzen anheben.", "Langsam senken."], []),
  E("ex-copenhagen", "Copenhagen Plank", "move", "recovery", "Athlet", ["Adduktoren", "Rumpf"], ["Bank"], 4, ["prävention", "adduktoren"], ["Oberes Bein auf der Bank.", "Hüfte anheben.", "Stabil halten."], ["Leistenbeschwerden"]),

  // ---------- MIND / RECOVER · Atmung & Achtsamkeit ----------
  E("ex-box-breathing", "Box-Atmung", "mind", "mind", "Einsteiger", ["Atmung", "Nervensystem"], [], 1, ["stress", "atmung", "fokus"], ["4 Sek einatmen.", "4 Sek halten.", "4 Sek aus, 4 Sek halten."], []),
  E("ex-478-breathing", "4-7-8 Atmung", "mind", "mind", "Einsteiger", ["Atmung", "Nervensystem"], [], 1, ["schlaf", "entspannung", "atmung"], ["4 Sek einatmen.", "7 Sek halten.", "8 Sek langsam ausatmen."], []),
  E("ex-coherence-breathing", "Kohärenz-Atmung", "mind", "mind", "Einsteiger", ["Atmung", "HRV"], [], 1, ["hrv", "stress", "atmung"], ["5–6 Atemzüge pro Minute.", "Gleich lang ein- und ausatmen.", "Ruhig und gleichmäßig."], []),
  E("ex-physiological-sigh", "Physiologischer Seufzer", "mind", "mind", "Einsteiger", ["Atmung"], [], 1, ["stress", "sofort", "atmung"], ["Doppelt durch die Nase einatmen.", "Lang durch den Mund ausatmen.", "2–3 Mal wiederholen."], []),
  E("ex-body-scan", "Body-Scan", "mind", "mind", "Einsteiger", ["Achtsamkeit"], [], 1, ["entspannung", "achtsamkeit", "schlaf"], ["Aufmerksamkeit durch den Körper wandern lassen.", "Spannungen wahrnehmen.", "Bewusst loslassen."], []),
  E("ex-nsdr", "NSDR / Yoga Nidra", "mind", "mind", "Einsteiger", ["Nervensystem", "Erholung"], [], 1, ["regeneration", "stress", "schlaf"], ["Bequem hinlegen.", "Geführter Tiefenentspannung folgen.", "Wach, aber ruhend bleiben."], []),
  E("ex-walking-meditation", "Gehmeditation", "mind", "mind", "Einsteiger", ["Achtsamkeit"], [], 2, ["achtsamkeit", "bewegung", "stress"], ["Langsam und bewusst gehen.", "Auf Fußkontakt achten.", "Atem mit Schritten verbinden."], []),
  E("ex-gratitude-journal", "Dankbarkeits-Journal", "mind", "mind", "Einsteiger", ["Mentale Gesundheit"], [], 0, ["stimmung", "reflexion"], ["Drei Dinge notieren.", "Konkret und bildhaft formulieren.", "Kurz nachspüren."], []),
  E("ex-progressive-relaxation", "Progressive Muskelentspannung", "mind", "mind", "Einsteiger", ["Muskulatur", "Nervensystem"], [], 1, ["entspannung", "schlaf", "stress"], ["Muskelgruppen nacheinander anspannen.", "Kurz halten.", "Bewusst lösen."], []),
  E("ex-focus-block", "Fokus-Block (Deep Work)", "mind", "mind", "Fortgeschritten", ["Kognition"], [], 0, ["fokus", "produktivität"], ["Ablenkungen entfernen.", "25–50 Minuten fokussiert arbeiten.", "Kurze Pause anschließen."], []),
];
