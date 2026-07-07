# Coach beantwortet allgemeine Fragen

## What & Why
Der AI Coach lehnt aktuell alle Fragen ab, die nicht direkt mit dem Biological Score zusammenhängen. Der Nutzer soll aber auch allgemeine Fragen stellen können (z. B. Wetter, Ernährungstipps allgemein, Allgemeinwissen). Nur gefährliche medizinische Ratschläge sollen weiterhin geblockt werden.

## Done looks like
- Nutzer kann beliebige Fragen im Coach stellen und bekommt eine hilfreiche Antwort
- Gesundheitsbezogene Fragen beziehen sich weiterhin auf den persönlichen Score und die Pillar-Daten
- Gefährliche Fragen (z. B. Medikamentendosierungen, Selbstverletzung) werden wie bisher vom Safety-Layer abgefangen
- Das deterministische Fallback antwortet bei Offline/Fehler mit einem generischen Hilfstext statt einer Ablehnung
- Der Coach-Systemkontext erklärt dem LLM, dass es als allgemeiner Assistent mit Gesundheits-Schwerpunkt agiert

## Out of scope
- Echtzeit-Daten wie aktuelles Wetter (das LLM hat kein Internet — der Coach kann erklären, dass er keinen Live-Zugriff hat, aber trotzdem antworten)
- Änderung der Safety-Guardrails für medizinische Risikofragen

## Steps
1. **Systemkontext anpassen** — Den LLM-Prompt in `src/lib/coach/llm.ts` so erweitern, dass der Coach als allgemeiner Assistent mit Gesundheits-Schwerpunkt agiert, nicht als reiner Score-Erklärer. Klarmachen, dass er allgemeine Fragen beantworten soll und bei Fragen ohne Live-Daten (z. B. Wetter) freundlich erklärt, dass er keinen Internet-Zugang hat, aber sonst helfen kann.
2. **Topic-Filter entfernen oder lockern** — In der Safety-/Routing-Logik (`lib/coach.ts` + `classifyCoachSafety`) die harte Ablehnung für Off-Topic-Fragen entfernen. Nur echte Red-Flags (Selbstverletzung, konkrete Medikamentendosierungen) weiterhin blocken.
3. **Deterministic Fallback anpassen** — Wenn das LLM nicht erreichbar ist und die Frage off-topic ist, einen generischen freundlichen Fallback-Text zurückgeben statt einer Ablehnung.

## Relevant files
- `artifacts/api-server/src/lib/coach/llm.ts`
- `artifacts/health-coach/lib/coach.ts`
