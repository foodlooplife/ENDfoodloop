# Daily Health Article im Mind-Pillar

## What & Why
Jeden Tag erscheint automatisch ein neuer, KI-generierter Gesundheitsartikel im Mind-Bereich. Der Artikel ist leicht verständlich, wissenschaftlich fundiert und deckt Themen wie Schlaf, Stress, Ernährung, Sport, Regeneration, mentale Stärke und Longevity ab. Er gibt dem Nutzer täglich einen Mehrwert abseits seiner Scores und stärkt die Gewohnheit, die App zu öffnen.

## Done looks like
- Im Mind-Pillar gibt es eine neue Sektion „Tagesartikel" (oder einen neuen Tab „Artikel" / „Lesen")
- Täglich erscheint automatisch ein anderer Artikel — ohne manuelles Anstoßen
- Der Artikel-Titel, Intro-Teaser und Volltext werden serverseitig per LLM generiert und für den Tag gecacht
- Thema und Inhalt werden kontextuell aus dem aktuellen Pillar-Zustand des Nutzers abgeleitet (z. B. schlechter Schlaf → Artikel über Schlafhygiene; hohe Belastung → Artikel über Regeneration)
- Als Fallback gibt es deterministische Artikel aus einer seeded Library, die offline und ohne LLM-Key funktionieren
- Design ist streng monochrom, Apple-like: großes Titelbild-Placeholder (grayscale SVG/gradient), Rubrik-Chip, Lesezeit, strukturierter Fließtext mit Zwischenüberschriften
- Artikel kann als Lesezeichen gespeichert werden (via AsyncStorage)
- Gespeicherte Artikel sind in einem „Gespeichert"-Abschnitt erreichbar
- Mindestens 7 deterministische Demo-Artikel decken alle Hauptthemen ab

## Out of scope
- Kommentare, Social Sharing oder Community-Feed-Integration
- Push-Benachrichtigung für neue Artikel (separater Task)
- Vollständige Artikeldatenbank / CMS-Backend
- Mehrsprachige Generierung (Artikel sind auf Deutsch)

## Steps
1. **Artikel-Datenmodell & deterministische Library** — Definiere den `HealthArticle`-Typ (id, date, pillarContext, topic, readingTimeMin, teaser, sections[{heading, body}], savedAt?). Baue in `lib/articleLibrary.ts` mindestens 7 seeded Demo-Artikel (je einer pro Hauptthema: Schlaf, Stress, HRV, Ernährung, Bewegung, Kognition, Longevity). Die Auswahl per Tag läuft deterministisch via `hashStr(isoDay)` — gleiche Logik wie in pillarEngines.

2. **Server-Endpunkt `/api/articles/daily`** — Neuer GET-Endpunkt im api-server. Er nimmt einen optionalen `pillarContext`-Query-Parameter (z. B. `recover_low,mind_stress`) und gibt einen Artikel zurück. Für den heutigen Tag wird das Ergebnis serverseitig in-memory gecacht (key = `isoDay + context`). Bei gesetztem LLM-Key generiert er via OpenAI-Proxy einen strukturierten Artikel; andernfalls liefert er einen Artikel aus der deterministischen Library. Output-Schema via `@workspace/api-zod` definieren und per `orval` codegen als Hook verfügbar machen.

3. **Mind-Pillar Integration** — Im Mind-Pillar (`app/pillar/[key].tsx`) eine neue `FeatureSection` „Tagesartikel" unter dem Plan-Tab einfügen. Der Abschnitt zeigt den Teaser-Card des heutigen Artikels (Rubrik-Chip + Lesezeit + erste 2 Sätze + „Weiterlesen"-Button). Die Section holt den Artikel über den orval-Hook oder fällt auf die deterministischen Library-Daten zurück.

4. **Artikel-Vollansicht** — Neue Stack-Screen `app/article/[id].tsx`. Zeigt Rubrik, Lesezeit, strukturierten Volltext (Überschriften + Absätze), Speichern-Button (Bookmark-Herz-Icon). Typ: monochrom, hohe Typographie-Hierarchie, `ScrollView` mit `SafeAreaView`.

5. **Gespeicherte Artikel** — AsyncStorage-Key `savedArticles` (Array von Artikel-IDs + Snapshot-Teaser). Im Mind-Pillar unter der Tagesartikel-Sektion ein „Gespeichert"-Toggle-Abschnitt (zeigt gespeicherte Artikel als kompakte Karten). `useSavedArticles`-Hook kapselt Lesen/Schreiben.

6. **Deterministische Kontext-Ableitung** — Kleiner Helfer `lib/articleContext.ts`: liest den aktuellen `FoodLoopContext` (score, schwächstes Pillar, recoveryReadiness, burnoutRisk) und gibt eine `ArticleContextKey[]`-Liste zurück, die als Query-Parameter an den Endpunkt übergeben wird. Stellt sicher, dass die Themenauswahl live auf den Nutzer-Score reagiert.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/api-server/src/routes/nutrition.ts`
- `artifacts/api-server/src/lib/coach/llm.ts`
- `lib/api-zod/`
- `lib/api-client-react/`
