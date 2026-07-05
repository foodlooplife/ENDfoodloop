# FoodLoop

Premium native Expo (iOS) AI Health Super App. Tägliche Gesundheitsmetriken → deterministischer **Biological Score** (4 Säulen: Recover / Move / Fuel / Mind) → erklärt vom AI Coach. Deutsche UI, ruhiges Apple-Design, **streng monochrom (schwarz/weiß)** mit dem FoodLoop-Logo (Teller + Gabel/Löffel).

## Run & Operate

- App-Workflow: `artifacts/health-coach: expo` — **nie** `expo` direkt, immer `restart_workflow`
- `pnpm --filter @workspace/health-coach run typecheck` — App-Typecheck
- `pnpm run typecheck` — vollständiger Workspace-Typecheck (baut zuerst die Libs)
- `pnpm run typecheck:validate` — wie `typecheck`, aber ohne `mockup-sandbox` (bekannter React-19-Typkonflikt); läuft als registrierter Validation-Step `typecheck`
- `node --import tsx --test lib/db/src/schemaMigrationsSync.test.ts` — prüft, dass jede Drizzle-Schema-Spalte eine passende Migration in `runMigrations.ts` hat (Validation-Step `schema-migrations-sync`)
- `node --import tsx --test lib/score-engine/src/recommendationQuality.test.ts lib/score-engine/src/scoreEngineV2.test.ts` — Score-Engine node:test-Suite: auditiert `buildRecommendations()` (tote Guardrails, Zero-Utility-Recs, No-Spam-Verstöße) und die Score-Engine-v2-Regeln (Validation-Step `score-engine-tests`)
- API-Server läuft separat: Workflow `artifacts/api-server: API Server` (Port 5000)
- Native Builds via EAS: `pnpm --filter @workspace/health-coach run build:preview` → Details in `artifacts/health-coach/EAS_BUILD.md`

## Stack

- Expo SDK 54, expo-router 6, React Native 0.81, React 19 (React Compiler aktiv)
- TypeScript 5.9, Reanimated 4, react-native-svg, expo-blur, expo-linear-gradient
- Persistenz: AsyncStorage; kein Backend-DB in der App selbst

## Schlüssel-Architektur-Entscheidungen

- **Score ist deterministisch.** `lib/scoreEngine.ts` → Rohdaten → 28-Tage-Baseline-Normalisierung → gewichtete Säulen. Der Coach *erklärt* nur; er berechnet nie neu. Der Zwilling *visualisiert* nur.
- **Streng monochrom.** `constants/colors.ts` ist vollständig grauskalig (g1–g7). Keine Farbtöne irgendwo — auch nicht in Datenwerten (z. B. `demoData.ts`). Einzige Ausnahme: **scoped Hellblau-Hologramm im Zwilling-Body** (aktiver 3D-Body `DigitalTwinBody3D.tsx` rendert einen transluzenten hellblauen anatomischen Hologramm-Körper; 2D-Fallback `DigitalTwinBody.tsx`), Tokens nur lokal, niemals in `colors.ts`.
- **Light-only.** `useColors()` gibt immer die helle Palette zurück — kein Dark Mode.
- **Coach LLM ist offline-sicher.** Echter LLM (Replit AI Integrations OpenAI-Proxy) im api-server, SSE-gestreamt via XHR (RN `fetch` hat kein `response.body`). Safety-Layer läuft vor und nach dem Modell. Fällt auf den deterministischen Generator (`lib/coach.ts`) zurück bei fehlendem Consent / Netz / Fehler.
- **Analytics: keine Vendor-SDKs.** PostHog + Sentry via plain `fetch` — kein `@sentry/node` (dessen OTEL bricht `@workspace/db`-Typing). Consent-gegated, health-scrubbed, no-op ohne Keys.
- **Motion: Reanimated/SVG/Gradient/Blur only.** Kein Skia, kein Three.js. Jede Animation respektiert `useReducedMotion`. SVG-Defs-IDs immer per `useId` instanz-eindeutig.

## Wo die Dinge leben (artifacts/health-coach)

- `constants/colors.ts` — Palette (Source of Truth). Zugriff via `hooks/useColors.ts`
- `lib/types.ts` — alle Domain-Typen
- `lib/scoreEngine.ts` — Score-Engine (Source of Truth)
- `lib/demoData.ts` — 90-Tage-Demo-Daten (mulberry32-seeded, stabil)
- `lib/pillarEngines.ts` — deterministische Engines pro Säule. **History-Vertrag:** `hist` endet IMMER mit `today`; Engines hängen `today` nie selbst an
- `lib/dailyPlan.ts` — Tagesplan-Builder (nur Komposition aus Pillar-Engines, keine neuen Metriken)
- `context/FoodLoopContext.tsx` — zentraler State + AsyncStorage-Persistenz
- `lib/coach.ts` / `lib/coachStream.ts` — deterministischer Coach + LLM-Streaming
- `app/(tabs)/` — `index` (Today), `twin` (Digitaler Zwilling, eigener Tab), `discover` (= Connect), `pillars`, `community`, `profile`
- `app/pillar/[key].tsx` — alle Säulen-Detailscreens (Übersicht/Plan/Track/Library/Verlauf)

## Gotchas

- `@expo/vector-icons` Feather kennt kein `sparkles` → `zap` / `message-circle` o. Ä. nutzen
- Tab-Routen im Web: `/twin`, `/discover`, `/pillars`, `/profile` (die `(tabs)`-Gruppe ist in der URL transparent)
- `expo-router` typed routes: neue Screens schlagen beim Typecheck fehl, bis der Expo-Workflow die Routen-Typen neu generiert → Workflow neu starten vor dem Typecheck
- Web-Screenshots von `/twin` und anderen Tabs: blank wegen LaunchSequence/Onboarding-Gate bei Web-Reloads → via Typecheck + Bundle verifizieren, nicht per Screenshot

## User preferences

- Kommunikation auf **Deutsch**
- Native Expo-App (kein PWA). Apple-Qualität, ruhiges Premium-Design (Glass/Blur, hohe Typografie)
- **Immer streng schwarz-weiß (monochrom) — keine Farbtöne.** FoodLoop-Logo überall dort einsetzen, wo es passt

## Pointers

- Workspace-Struktur → `pnpm-workspace`-Skill
- Mobile-Konventionen → `expo`-Skill
- Durable Lessons (Gotchas, Architektur-Entscheidungen) → `.agents/memory/`
