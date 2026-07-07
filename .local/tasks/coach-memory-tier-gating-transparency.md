# AI Coach: Memory, Tier-Gating & Transparency

## What & Why
Der AI Coach existiert bereits als vollständiges System mit LLM-Streaming, Safety-Layer und Rollen. Diese drei fehlenden Schichten vervollständigen ihn zu einem echten persönlichen Coach:

1. **Coach Memory** — der Coach merkt sich dauerhafte Präferenzen (Trainingszeit, Ernährungsstil, Verletzungen, Motivationsstil) und nutzt sie in jeder Antwort automatisch.
2. **Tier-Gating** — Free-Nutzer haben ein Tageslimit (3 Nachrichten), sehen nach dem Limit einen Upsell-Prompt für Athlete; Paid-Nutzer haben unbegrenzten Zugang.
3. **Context-Transparency** — jede Coach-Antwort zeigt klein an, welche Daten gerade genutzt werden (z. B. „Basierend auf Schlaf, HRV, Trainingslog heute").
4. **Pillar-Shortcuts** — jeder der vier Pillar-Screens bekommt einen kontextuellen „Coach fragen"-Button, der den Coach mit einer vorausgefüllten Frage zum jeweiligen Pillar öffnet.
5. **Admin-Controls** — im Admin-Dashboard gibt es eine Coach-Seite, auf der Admins den System-Prompt und Safety-Regeln über die UI bearbeiten können (Feature-Flag-ähnliches Pattern).

## Done looks like
- Der Coach-Screen zeigt nach jeder Antwort eine diskrete Zeile wie „Basierend auf: Schlaf, HRV, Trainingslog"
- Free-Nutzer sehen nach 3 Nachrichten pro Tag eine Karte mit Upsell zur Athlete-Subscription; bereits bezahlte Nutzer sehen sie nie
- Wenn ein Nutzer beim Check-in angibt „trainiere lieber morgens", merkt sich der Coach das und erwähnt es bei passenden Empfehlungen in Zukunft
- Auf dem Recover-Pillar-Screen gibt es einen Button „Coach nach Schlaf fragen", der direkt zum Coach navigiert mit vorausgefüllter Frage
- Im Admin-Dashboard gibt es eine neue „Coach"-Seite mit Textfeld für den System-Prompt und Liste editierbarer Safety-Keywords

## Out of scope
- Voice Coach (existiert bereits)
- Connect-Sharing / Social-Captions (eigener Task)
- Tool-Calling / Function-Calling-Architektur für autonome Coach-Aktionen
- CGM / Biomarker / Longevity-Tier-spezifische Kontexte (kein Demo-Daten-Fundament)
- Echte Billing-Prüfung (nutzt das bestehende Subscription-Tier aus dem Context)

## Steps

1. **CoachMemory-Typ und Persistenz** — Definiere `CoachMemory` (bevorzugte Trainingszeit, Ernährungsstil, Verletzungen, Motivationsstil) als Teil des `FoodLoopContext`, persistiert über AsyncStorage. Initialisiert leer, mergeble ohne Breaking Changes.

2. **Memory ins Coach-Context einweben** — `buildCoachContext` und den LLM-Prompt-Builder erweitern, sodass gespeicherte Präferenzen als zusätzlicher Abschnitt in den System-Prompt eingehen (nur wenn vorhanden). Der Coach soll Memory-Einträge auch aus Nutzerantworten ableiten und per `updateCoachMemory` speichern.

3. **Tier-Gating im Coach-Screen** — Tageslimit (3 Nachrichten) für Free-Nutzer in `FoodLoopContext` tracken (tagesbasiert, auto-reset). Wenn Limit erreicht: Input-Feld deaktivieren, Upsell-Karte im Chat einblenden. Paid-Nutzer (Athlete/Longevity) sind unbegrenzt.

4. **Context-Transparency-Zeile** — Jede `CoachResponse` bekommt ein optionales `dataSources: string[]`-Feld. Server-Route und deterministischer Generator füllen es mit den genutzten Daten-Labels. Im Chat-Bubble-Design wird es als kleine graue Zeile unterhalb der Antwort gerendert.

5. **Pillar-Shortcuts** — In `app/pillar/[key].tsx` einen „Coach fragen"-Button in die Header-Region jedes Pillars einbauen. Der Button navigiert zu `/(tabs)/coach?intent=ask&q=<pillar-spezifische Frage>`. Die vier Fragen sind pillar-spezifisch (Recover: Schlaf/HRV, Move: Training/Load, Fuel: Ernährung/Protein, Mind: Stress/Fokus).

6. **Admin Coach-Seite** — Im Admin-Dashboard (`artifacts/admin-dashboard`) eine neue Seite `/admin/coach` anlegen. Sie lädt den aktuellen System-Prompt und Safety-Keyword-Liste aus der API (neuer GET/PUT `/api/admin/coach-config`), zeigt beide in editierbaren Feldern und hat einen Speichern-Button. Konfiguration wird serverseitig in der DB persistiert (neues `coach_config`-Schema) und beim nächsten LLM-Aufruf geladen.

## Relevant files
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/lib/coachStream.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/api-server/src/routes/coach.ts`
- `artifacts/api-server/src/lib/coach/llm.ts`
- `artifacts/admin-dashboard/src/pages/flags.tsx`
- `artifacts/admin-dashboard/src/pages/admin.tsx`
- `lib/coach-core/src/safety.ts`
