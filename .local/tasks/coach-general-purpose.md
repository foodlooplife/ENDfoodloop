# Coach als General-Purpose AI öffnen

## What & Why
Der AI Coach lehnt derzeit alle Fragen ab, die nicht direkt mit Gesundheit zusammenhängen — Wetter, Alltag, Rezepte, allgemeine Ratschläge etc. werden mit einer festen Abweisung beantwortet. Der Nutzer erwartet eine Erfahrung wie ChatGPT: der Coach beantwortet jede Frage natürlich und kompetent, bringt dabei seinen Gesundheitskontext als Stärke ein, ohne sich dahinter zu verstecken.

## Done looks like
- Der Coach beantwortet allgemeine Fragen (Wetter, Kochen, Alltag, Reise, Technik…) normal und hilfreich auf Deutsch.
- Gesundheits- und Score-Fragen beantwortet er weiterhin mit dem vollen Kontext (Biological Score, Pillars, Drivers).
- Die Notfall-Guardrails (Suizid, Brustschmerz, Ohnmacht etc.) bleiben unverändert aktiv.
- Echte medizinische Diagnosen / Dosierungen werden weiterhin sanft abgelehnt.
- Der Coach bleibt kurz und klar, aber das harte 120-Wort-Limit entfällt — bei längeren Themen darf er ausführlicher sein.
- Das Verhalten ist konsistent: sowohl der LLM-Pfad (api-server) als auch der deterministische Offline-Fallback (`lib/coach.ts` im Expo-App) verhalten sich analog.

## Out of scope
- Änderungen an der Safety-Klassifizierung (`RED_FLAGS` / `MEDICAL_FLAGS`) — diese bleiben exakt so.
- Änderungen am Score-Engine oder den Pillar-Engines.
- Neue Features (Suche, Bild-Input, Web-Zugriff).

## Steps
1. **System-Prompt öffnen** — In `buildSystemPrompt` (`artifacts/api-server/src/lib/coach/llm.ts`) die Regel "Empfehle nur Lifestyle/Training/Recovery/Ernährung" durch eine offene Instruktion ersetzen: Der Coach beantwortet jede Frage freundlich auf Deutsch; bei Gesundheitsthemen nutzt er den gegebenen Kontext; bei allgemeinen Themen antwortet er wie ein hilfreicher Assistent. Das harte ~120-Wort-Limit wird zu einer weichen Empfehlung ("knapp, sofern das Thema es erlaubt").
2. **Offline-Fallback anpassen** — In `lib/coach.ts` der Expo-App den gleichen Geist übernehmen: bei Fragen, die keinem Health-Muster entsprechen, eine offene, freundliche Antwort geben statt die fixe Abweisung "Dazu kann ich keine Auskunft geben".
3. **Streaming-Route prüfen** — In `artifacts/api-server/src/routes/coach.ts` (SSE-Message-Route) sicherstellen, dass kein zusätzlicher topic-filter vor dem LLM-Aufruf sitzt, der allgemeine Fragen abfängt.
4. **Manuell testen** — Eine allgemeine Frage ("Wie wird das Wetter heute?") und eine Gesundheitsfrage senden; beide müssen korrekt beantwortet werden; Notfall-Term ("Suizid") muss weiterhin die Safety-Response auslösen.

## Relevant files
- `artifacts/api-server/src/lib/coach/llm.ts`
- `lib/coach-core/src/safety.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/api-server/src/routes/coach.ts`
