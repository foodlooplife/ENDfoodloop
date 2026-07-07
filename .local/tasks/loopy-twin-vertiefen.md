# Loopy: Zwilling persönlicher & lernfähiger

## What & Why
Der Digitale Zwilling (Loopy) ist tief gebaut, fühlt sich an mehreren Stellen aber noch generisch an: Muster nutzen feste Schwellen für alle, Szenarien rechnen mit Fix-Multiplikatoren, Lernstufen sind reine Labels ohne spürbaren Effekt, Befunde kann man nur ablehnen (nicht bestätigen), und die Konfidenz ist nur ein angehängter Satz. Diese fünf Verbesserungen machen Loopy persönlicher, transparenter und „lernender" — alles deterministisch und ohne den Biological Score je neu zu berechnen.

## Done looks like
- **Persönliche Muster:** Loopys erkannte Muster lösen relativ zur *eigenen* Baseline des Nutzers aus (statt globaler Fix-Schwellen wie „Schlafeffizienz < 85 %"). Wer generell gut schläft, sieht nicht ständig denselben „Befund".
- **Persönliche Szenarien:** Jede „Was wäre wenn"-Simulation begründet ihre Prognose aus den echten Vergleichstagen des Nutzers (z. B. „an deinen Tagen mit +30 Min Schlaf lag deine HRV im Schnitt X höher") inkl. Hinweis auf die Datenbasis; fehlen Vergleichstage, fällt sie ruhig auf eine generische Schätzung zurück.
- **Fühlbare Lernstufen:** Jede Stufe (Erster Kontakt → Muster → Persönliches Modell → Vorausschauend) schaltet eine konkrete, sichtbare Fähigkeit frei (z. B. personalisierte Muster, personalisierte Szenarien, ein „Morgen"-Ausblick). Gesperrte Fähigkeiten zeigen ruhig, was bis zur nächsten Stufe fehlt.
- **Befunde bestätigen/korrigieren:** Zu jedem erkannten Muster (und „Was hat sich verändert"-Eintrag) gibt es „Stimmt / Stimmt nicht". Bestätigte Befunde landen als „vom Nutzer bestätigt" im Loopy-Gedächtnis mit erhöhter Anzeige-Konfidenz; die bestehende Ablehn-Logik bleibt erhalten.
- **Konfidenz als ruhiges Signal:** Loopys Antworten und Musterkarten tragen ein dezentes, monochromes Konfidenz-Signal (3 Stufen) statt nur eines Textsatzes — mit zugänglichem Text-Label.

## Out of scope
- Keine echte ML / kein Training; alles bleibt deterministisch und regelbasiert.
- Der Biological Score und `scoreEngine.ts` werden **nicht** verändert — der Zwilling visualisiert und erklärt nur.
- Kein Umbau des Hologramm-Bodys, kein „Verlauf zurückspulen" (bewusst nicht gewählt).
- Keine neuen Datenquellen/Backend-Endpoints; alles aus vorhandener History + heutigen Metriken.
- Keine neuen Consent-Blöcke; weiter über bestehendes `digital_twin` (Block L) gegatet.

## Steps
1. **Muster auf persönliche Baseline normalisieren** — In der Mustererkennung die hartkodierten globalen Schwellen (z. B. Schlafeffizienz < 85, Trainingslast 40–110, Stress > 3.0, Schritte ≥ 9000, Schlafkonsistenz > 82) durch Schwellen ersetzen, die aus der eigenen ~28-Tage-Verteilung des Nutzers abgeleitet sind (Median/Perzentile), analog zur Baseline-Normalisierung der Score-Engine. Die 7 Detektoren bleiben, lösen aber relativ zum persönlichen Normalwert aus; Beschreibungstexte entsprechend auf „relativ zu deinem Normal" umformulieren. History-Vertrag beachten (hist endet mit today; today aus Baselines ausschließen).

2. **Persönliche Szenarien aus echter Historie** — Die Simulationsdeltas nicht mehr nur aus dem Defizit × Fix-Faktor bilden, sondern aus den echten Vergleichstagen des Nutzers: pro Szenario die passenden Tage/Wochen finden (mehr Schlaf, ≥3× Zone 2, niedriger Stress, mehr Protein, Erholungstage) und die beobachtete Ø-Differenz in der relevanten Säule/Metrik als Evidenz nutzen. Stichprobengröße/Datenbasis im Text nennen; bei zu wenig Vergleichstagen ruhig auf die bisherige generische Schätzung zurückfallen. Bleibt reine Visualisierung — der reale Score wird nie neu berechnet. Disclaimer beibehalten.

3. **Fühlbare Lernstufen / Fähigkeiten freischalten** — Pro Twin-Stufe ein deterministisches Set konkreter Fähigkeiten definieren, das beim Erreichen der Stufe sichtbar freigeschaltet wird (statt nur Label): z. B. „Muster" → personalisierte Musterkarten, „Persönliches Modell" → personalisierte Szenarien, „Vorausschauend" → ein „Morgen"-Ausblick. In der Übersicht/Accuracy-Sektion gesperrte vs. freigeschaltete Fähigkeiten ruhig darstellen und zeigen, was bis zur nächsten Stufe fehlt. Monochrom, kein Dark Mode.

4. **Befunde bestätigen/korrigieren (Loopy lernt mit)** — Symmetrisch zur bestehenden „Stimmt nicht"-Ablehnung eine persistente, consent-gegatete Positiv-Bestätigung ergänzen (eigener gespeicherter Zähler/Map analog zur Negativ-Logik). „Stimmt / Stimmt nicht" an jeder Musterkarte und jedem „Was hat sich verändert"-Eintrag. Bestätigte Muster werden zu Gedächtnis-Einträgen mit Quelle `user_confirmed` und erhöhter Anzeige-Konfidenz; die Quelle `user_confirmed` im Gedächtnis-Tab sichtbar machen. Bestehender Negativ-Pfad (Ausgrauen ab 3×, De-Priorisierung der Empfehlungen) bleibt unverändert.

5. **Konfidenz als ruhiges visuelles Signal** — Die vorhandene deterministische Konfidenz-Logik beibehalten, aber statt eines reinen Textsatzes ein dezentes monochromes 3-Stufen-Signal (z. B. Punkte/Chip mit Label) an Loopys Antworten (Ask-Your-Twin) und an Musterkarten anzeigen. Zugängliches Text-Label behalten; `useReducedMotion` respektieren.

**Architektur-Leitplanken (für alle Schritte):** deterministisch, kein ML; **streng monochrom** (keine Farbtöne in `colors.ts`; scoped blue/orange nur im `DigitalTwinBody`); alles über `digital_twin`/Block-L-Consent gegatet; der Zwilling **visualisiert nur**, er berechnet den Score nie neu; deutsche UI; Reanimated/SVG only mit `useReducedMotion`; vor dem Typecheck den Expo-Workflow neu starten (typed routes); Pillar-/Lib-Tests via `node --test`.

## Relevant files
- `artifacts/health-coach/app/(tabs)/twin.tsx`
- `artifacts/health-coach/lib/twinPatterns.ts`
- `artifacts/health-coach/lib/twinAccuracy.ts:188-258`
- `artifacts/health-coach/lib/twinMemory.ts:158-216`
- `artifacts/health-coach/lib/coachConfidence.ts`
- `artifacts/health-coach/lib/digitalTwin.ts:281-511`
- `artifacts/health-coach/components/DigitalTwinBody.tsx`
- `artifacts/health-coach/lib/consentGates.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
