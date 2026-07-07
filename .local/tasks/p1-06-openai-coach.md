# Echter AI-Coach (LLM) mit Guardrails

## What & Why
Der Coach ist heute ein deterministischer Template-Generator. Phase 1 ersetzt das durch ein echtes LLM, das die Scores erklärt, den Tagesplan begründet, Wochenanalysen liefert und Nutzerfragen beantwortet — mit strengen Sicherheitsleitplanken (keine medizinischen Diagnosen) und consent-pflichtiger Verarbeitung.

## Done looks like
- Endpunkte funktionieren: Coach-Nachricht, Tagesplan, Check-in, Wochenanalyse (Master-Prompt Abschnitt 7).
- Der Coach nutzt ein echtes LLM über den Replit-AI-Integrations-Proxy (kein eigener Key nötig) und erhält pseudonymisierten Score-/Kontext statt Rohdaten.
- Die bestehende Sicherheits-/Safety-Schicht bleibt aktiv: Red-Flag-Erkennung, medizinische Disclaimer, Routing bei Notfällen; das LLM kann den Score nicht verändern (erklärt nur).
- AI-Verarbeitung ist consent-gated (AI Processing Consent); ohne Consent fällt der Coach auf den deterministischen Pfad zurück.
- Antworten streamen weiterhin progressiv mit den bestehenden Action-Chips/Quick-Replies in der Coach-UI.
- `pnpm run typecheck` ist grün; bestehende Coach-Tests bleiben grün.

## Out of scope
- Vector-DB/Embeddings für Langzeit-Personalisierung (Phase 2).
- Änderungen an der Score-Berechnung.

## Steps
1. **LLM-Anbindung** — Den `ai-integrations-openai`-Skill befolgen und einen serverseitigen Coach-Endpunkt bauen, der Kontext + System-Prompt an das Modell schickt.
2. **Sichere Prompts** — System-Prompts mit Guardrails (keine Diagnosen, Disclaimer, keine sensiblen Daten ohne Consent); nur pseudonymisierten Kontext senden.
3. **Safety-Layer wiederverwenden** — Die vorhandene `checkSafety`-Logik vor/nach dem LLM anwenden; Fallback auf deterministischen Generator bei fehlendem Consent oder Modellfehler.
4. **Endpunkte** — message/daily-plan/check-in/weekly-review in OpenAPI + Server umsetzen.
5. **App-Anbindung** — Coach-Screen auf die echten Endpunkte umstellen, Streaming/Chips/Quick-Replies erhalten.

## Architectural notes
- KI erklärt nur, ändert nie den Score (replit.md). Keine Health-Daten unkontrolliert an die KI (Master-Prompt Abschnitt 9/21).

## Relevant files
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/lib/coach.test.ts`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/api-server/src/routes/index.ts`
- `lib/api-spec/openapi.yaml`
