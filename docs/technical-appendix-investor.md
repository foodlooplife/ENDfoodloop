# FoodLoop — Technischer Anhang für Investoren
**Stand: Juli 2026 · Vertraulich**

---

## Inhaltsverzeichnis

1. [Architekturüberblick](#1-architekturüberblick)
2. [Monorepo-Struktur](#2-monorepo-struktur)
3. [Mobile App — Technischer Stack](#3-mobile-app--technischer-stack)
4. [API-Server](#4-api-server)
5. [Datenbankschema](#5-datenbankschema)
6. [Score-Engine (deterministischer Kern)](#6-score-engine-deterministischer-kern)
7. [KI-Coach-Architektur](#7-ki-coach-architektur)
8. [Consent & Privacy-Architektur (DSGVO)](#8-consent--privacy-architektur-dsgvo)
9. [Wearable-Integrationen](#9-wearable-integrationen)
10. [Monetarisierung & Billing](#10-monetarisierung--billing)
11. [Observability, Logging & Sicherheit](#11-observability-logging--sicherheit)
12. [Geteilte Bibliotheken (@workspace)](#12-geteilte-bibliotheken-workspace)
13. [API-Oberfläche (vollständige Route-Liste)](#13-api-oberfläche-vollständige-route-liste)
14. [Test-Architektur](#14-test-architektur)
15. [Build, Deployment & EAS](#15-build-deployment--eas)
16. [Skalierbarkeit & Betrieb](#16-skalierbarkeit--betrieb)
17. [Technische Differenzierung (Moat)](#17-technische-differenzierung-moat)

---

## 1. Architekturüberblick

FoodLoop ist eine **native iOS-App** mit Premium-KI-Gesundheits-Coach, gebaut auf einem TypeScript-Monorepo. Die Architektur folgt einem klaren Contract-First-Ansatz: OpenAPI-Spec zuerst, generierte Typen und Zod-Schemas auf Server und Client, kein manueller Typ-Sync.

```
┌─────────────────────────────────────────────────────────────────────┐
│                          FoodLoop Monorepo                          │
│                     (pnpm workspaces, TypeScript)                   │
├────────────────────┬────────────────────┬───────────────────────────┤
│   artifacts/       │   lib/             │   artifacts/              │
│   health-coach     │   (shared libs)    │   api-server              │
│   ─────────────    │   ─────────────    │   ─────────────────       │
│   Expo SDK 54      │   score-engine     │   Express 5 + TypeScript  │
│   React Native     │   db (Drizzle)     │   Port 5000               │
│   expo-router 6    │   api-zod          │   PostgreSQL (Drizzle)    │
│   React 19         │   api-client-react │   Clerk Auth              │
│   Reanimated 4     │   coach-core       │   OpenAI GPT-4o (SSE)     │
│   Three.js / GL    │   wrapped          │   Stripe + RevenueCat     │
│   Clerk (@expo)    │   object-storage   │   Pino Logging            │
│                    │                    │   node-cron Scheduler     │
└────────────────────┴────────────────────┴───────────────────────────┘
         │                                           │
         └──────────────── REST/SSE ─────────────────┘
                     (Replit Reverse Proxy,
                      mTLS, path-based routing /api)
```

**Datenpfade:**
- Wearable-Rohdaten (Apple HealthKit / Oura / WHOOP / Garmin / Polar) → `/api/health/import` → `raw_health_data` → normalisiert in `health_metrics` / `daily_health_summary`
- `daily_health_summary` → `@workspace/score-engine` → `scores`-Tabelle → API-Response an App
- App-State (AsyncStorage) → `/api/me/sync-state` → `app_state_snapshots` (Cloud-Backup)
- LLM-Anfrage → Safety-Layer → OpenAI GPT-4o (SSE) → Safety-Layer (Post) → App

---

## 2. Monorepo-Struktur

```
foodloop/
├── artifacts/
│   ├── health-coach/          # iOS/Android/Web-App (Expo)
│   ├── api-server/            # REST API Backend
│   ├── admin-dashboard/       # Internes Admin-Panel (React/Vite)
│   └── partner-dashboards/    # B2B Partner-Portal (React/Vite)
├── lib/
│   ├── score-engine/          # Deterministischer Score-Algorithmus
│   ├── db/                    # Drizzle-Schema + Migrations (29 Tabellen)
│   ├── api-zod/               # OpenAPI → Zod-Schemas (Code-generiert)
│   ├── api-client-react/      # OpenAPI → React-Query-Hooks (Code-generiert)
│   ├── api-spec/              # OpenAPI 3.1 Spec (Single Source of Truth)
│   ├── coach-core/            # LLM Safety-Filter + Coaching-Logik
│   ├── wrapped/               # FoodLoop Wrapped (Jahresrückblick-Engine)
│   └── object-storage-web/    # GCS-Upload-Utilities (Web)
├── scripts/
│   └── src/
│       └── seed-shop-products.ts
├── pnpm-workspace.yaml        # Workspace-Katalog + Versionsübersteuerungen
├── tsconfig.base.json         # Strikte TS-Defaults (shared)
└── tsconfig.json              # Composite-Solution für Libs
```

**TypeScript-Modell:**
- `lib/*` sind *composite*, emit declarations via `tsc --build`
- `artifacts/*` sind *leaf* packages (`--noEmit`), kein cross-artifact import
- Inkrementelle Kompilierung via `.tsbuildinfo` (< 4 s warm rebuild)
- `pnpm run typecheck` = vollständiger Workspace-Check (baut Libs zuerst)

---

## 3. Mobile App — Technischer Stack

### Kern-Framework

| Technologie | Version | Zweck |
|---|---|---|
| Expo SDK | 54.0.27 | Managed Workflow + EAS |
| React Native | 0.81.5 | Natives UI-Rendering |
| expo-router | 6.0.17 | File-based Routing, Typed Routes |
| React | 19.1.0 | UI-Library (React Compiler aktiv) |
| TypeScript | 5.9.2 | Strict-Mode, keine impliziten `any` |

### Navigation & Routing

Expo Router 6 mit File-System-basiertem Routing:
```
app/
├── (auth)/           # Sign-in, Sign-up, Reset-Password
├── (tabs)/           # 6 Haupt-Tabs: Home, Loop, Zwilling, Community, Shop, Profil
│   ├── index.tsx     # Today / Biological Score Dashboard
│   ├── loop.tsx      # Pillar-Übersicht
│   ├── twin.tsx      # Digitaler Zwilling (GL 3D)
│   ├── discover.tsx  # Community + Partner
│   ├── shop.tsx      # Supplement- & Produkte-Shop
│   ├── profile.tsx   # Profil, Mitgliedschaft, Datenschutz
│   └── coach.tsx     # KI-Coach (SSE-Streaming)
├── pillar/[key].tsx  # Dynamischer Pillar-Detailscreen
├── move/             # Run, Workout, Custom
├── exercise/[id].tsx # Übungsdetail
├── product/[id].tsx  # Produktdetail
├── article/[id].tsx  # Artikel-Reader
├── checkout/         # Payment-Flow (address → payment → confirmation)
├── onboarding.tsx    # Multi-Step-Onboarding
├── breathwork.tsx    # Atemübung
├── rehab.tsx         # Reha-Modus
├── checkin.tsx       # Täglicher Check-in (Modal)
└── wrapped.tsx       # FoodLoop Wrapped
```

**Deep-Linking:** `foodloop://` URL-Schema für Siri Shortcuts
(`/score-detail`, `/checkin`, `/breathwork`, `/pillar/[key]`)

### Animation & Rendering

| Bibliothek | Version | Einsatz |
|---|---|---|
| react-native-reanimated | 4.1.1 | Shared Values, Worklets, Layout-Animationen |
| react-native-svg | 15.12.1 | Biologischer Score, Pillar-Charts, Sparklines |
| expo-linear-gradient | 15.0.8 | Hero-Cards, Pillar-Farbverläufe |
| expo-blur | 15.0.8 | Glass-Morphism-Effekte |
| expo-gl / expo-three | 16.0.10 / 8.0.0 | Digitaler Zwilling (3D GL-Body) |
| three.js | 0.166.0 | ShaderMaterial (Hologramm-Körper) |

**Digitaler Zwilling:** `DigitalTwinBody3D.tsx` rendert einen anatomischen Hologramm-Körper via OpenGL ES / expo-three mit einem selbst-leuchtenden `ShaderMaterial` (Fresnel-Blau, transluzent). Rotierbar, weißer Boden. 2D-Fallback `DigitalTwinBody.tsx` für ältere Geräte.

**Animationsregeln:**
- Alle Animationen respektieren `useReducedMotion` (WCAG AA)
- SVG-Defs-IDs per `useId()` instanz-eindeutig (kein ID-Clash bei Multi-Instance)
- Kein Skia, kein React Native Paper — nur Reanimated + SVG + Gradient + Blur

### State-Management

- **FoodLoopContext** (`context/FoodLoopContext.tsx`): Zentraler React-Context mit AsyncStorage-Persistenz
- **Persistierte Felder:** Profil, Check-in-Verlauf, Mahlzeitenlog, Workout-Log, Consent-Status, Onboarding-Zustand, Wearable-Sync-Timestamps, Rewards-Ledger, Shop-Cart
- **Server-State:** TanStack React Query v5 mit generierten Hooks aus `@workspace/api-client-react`
- **Offline-Safety:** Score-Engine und deterministischer Coach-Generator arbeiten vollständig offline, kein API-Aufruf notwendig

### Gesundheitsdaten-Zugriff

| SDK | Platform | Zweck |
|---|---|---|
| react-native-health 1.19.0 | iOS | Apple HealthKit (HRV, Schlaf, Puls, Schritte) |
| react-native-health-connect 3.5.3 | Android | Health Connect API |

Berechtigungs-Strings in `ios.infoPlist` (app.json):
- `NSHealthShareUsageDescription` — Daten lesen
- `NSHealthUpdateUsageDescription` — Daten schreiben (Workouts)

### Authentifizierung (Mobile)

- `@clerk/expo ^3.6.2` — Clerk Auth im Expo-Kontext
- expo-router `Stack.Protected` als Route-Guard
- JWT-Token → Bearer auf jedem API-Request via Custom-Fetch-Wrapper
- Biometrische Entsperrung via `expo-local-authentication`

### Push-Benachrichtigungen

- `expo-notifications ~0.32.17`
- Tägliche Reminder via Server-seitigem Cron-Scheduler (`dailyReminderScheduler.ts`)
- Tokens in `push_tokens`-Tabelle (Platform: apns / fcm)
- Inhalt consent-gegated: nur wenn `push_notifications` konsent gesetzt

### Rezept- & Mahlzeiten-Engine

- **120 Rezeptvorlagen** (`lib/data/meals.ts`): 30 Frühstück, 35 Mittag, 25 Snack, 30 Abend
- **113 Lebensmittel** (`lib/data/foods.ts`): vollständige Makros + Mikros pro Portion
- `buildWeekMealPlan()` → 7-Tage-Plan basierend auf Profil und Pillar-Scores
- `buildShoppingList()` → aggregierter Einkaufszettel aus Plan (sortiert nach Kategorie)
- Open Food Facts Integration: Barcode-Scan → Produktdaten-Lookup via `/api/nutrition/barcode`

---

## 4. API-Server

### Framework & Konfiguration

```
Express 5.2.1 (TypeScript, ESM-kompatibel via esbuild)
Port: 5000 (Umgebungsvariable PORT)
Base Path: /api
Trust Proxy: 1 (Replit Reverse Proxy)
```

### Middleware-Stack (in Reihenfolge)

1. **pino-http** — strukturiertes Request-Logging (jede Anfrage mit Latenz, Status, Route)
2. **CORS** — konfiguriert für Replit-Dev-Domain + Production-Domains
3. **cookie-parser** — Session-Cookie-Parsing
4. **Clerk-Proxy-Middleware** — JWT-Validierung via `@clerk/express`
5. **requireAuth** — Route-Guard (wirft 401 wenn kein gültiger JWT)
6. **requireRole(role)** — Rollen-Guard (user / partner / admin / corporate_admin usw.)
7. **Zod-Validierung** — Request-Body-Validierung mit generierten `*Body`-Schemas aus `@workspace/api-zod`

### LLM-Coach-Transport (SSE über XHR)

React Native `fetch` unterstützt kein `response.body` (Streaming). FoodLoop löst dies mit:
- Server: Express Route streamt OpenAI-Antwort via **Server-Sent Events (SSE)** (`text/event-stream`)
- Client: XHR (`XMLHttpRequest`) mit `onprogress`-Handler liest den Stream chunk-weise
- Fallback: Deterministischer Generator (`lib/coach.ts`) bei Netzwerkfehler, fehlender Einwilligung oder LLM-Timeout

### Tägliche Cron-Jobs

| Job | Zeitplan | Zweck |
|---|---|---|
| `dailyReminderScheduler` | 07:30 Uhr täglich | Push-Reminder an aktive Nutzer (consent-gated) |
| `articleGenerationJob` | 06:00 Uhr täglich | GPT-4o generiert täglichen personalisierten Artikel |
| `wrappedSnapshotJob` | Monatlich, Wochentlich | FoodLoop-Wrapped-Snapshots upsert |
| `weeklyReviewJob` | Sonntag 20:00 Uhr | Wöchentliche Zusammenfassung per E-Mail |

---

## 5. Datenbankschema

**Technologie:** PostgreSQL via **Drizzle ORM** (typsicher, kein raw SQL erforderlich)
**Migrations:** Inline-Migrations via `runMigrations.ts` (kein separates Migration-Tool nötig, läuft beim Server-Start)
**Stand:** 15 angewendete Migrationen (0000–0014)

### Vollständige Tabellen-Liste (29 Tabellen)

#### Benutzer & Auth
| Tabelle | Beschreibung |
|---|---|
| `users` | Kernprofil: UUID PK, Clerk-User-ID, E-Mail, Rolle, Entitlement, Stripe/Store-IDs, Demo-Flag, Trial-Ablauf, Billing-Adresse (JSONB) |

**Entitlement-Tiers:** `free` · `athlete` · `longevity` · `demo`

**Benutzerrollen:**
```
user | coach | partner | admin |
corporate_admin | insurance_admin | physio | lab_partner
```

#### Gesundheitsdaten
| Tabelle | Beschreibung |
|---|---|
| `health_connections` | OAuth-Verbindungen zu Wearables (Provider, verschlüsselte Token, Permission-Liste, Sync-Timestamp) |
| `raw_health_data` | Rohe Wearable-Datenpunkte; Dedup-Index auf `(userId, provider, date)` verhindert Doppel-Imports |
| `health_metrics` | Normalisierte Tagesmetriken (HRV, RHR, Schritte, Schlaf) — aggregiert aus raw_health_data |
| `daily_health_summary` | Tages-Rollup (Kalorien, Protein, Wasser, aktive Minuten) |
| `scores` | Biologischer Score + 6 Sub-Scores pro Tag; Unique-Constraint auf `(userId, date)` |

#### KI & Coach
| Tabelle | Beschreibung |
|---|---|
| `recommendations` | Tagesempfehlungen (pillarKey, Titel, Aktion, Impact-Score) |
| `articles` | LLM-generierte Gesundheitsartikel (Status: draft/published/archived, Sicherheits-geprüft) |
| `llm_usage_log` | Jede LLM-Anfrage: Modell, Token-Anzahl, Latenz, Rolle, Kosten-Estimate |
| `coach_config` | Admin-seitige Coach-Konfiguration (System-Prompt-Overrides, Feature-Flags) |
| `app_state_snapshots` | JSON-Backup des App-Zustands (ermöglicht Geräte-Wechsel ohne Datenverlust) |

#### Consent & DSGVO
| Tabelle | Beschreibung |
|---|---|
| `consents` | Eine Zeile pro `(userId, consentType)`; Status-Spalte: `pending` · `granted` · `revoked`; cascade-delete mit User |
| `audit_log` | Unveränderlicher Log aller sicherheitsrelevanten Aktionen; cascade-delete mit User (selbst-löschend bei DSGVO-Löschantrag) |
| `privacy_requests` | DSGVO-Anfragen (export / deletion / correction); Status-Tracking |

**Consent-Typen** (14 Blöcke):
```
essential | ai_processing | push_notifications | email_marketing |
analytics | research_participation | data_sharing | wearable_sync |
biometric_processing | health_data_storage | location_services |
third_party_integrations | personalization | email_health_details
```

#### Monetarisierung
| Tabelle | Beschreibung |
|---|---|
| `purchases` | Stripe/RevenueCat-Transaktionen (Provider, Produkt-ID, Betrag, Status) |
| `shop_products` | 60 vorbelegte Supplement-Produkte (Name, Preis, Kategorie, Pillar-Tag, Tier-Anforderung) |
| `shop_orders` | Bestellungen mit Status (pending → paid → shipped → delivered) |
| `reward_triggers` | Reward-Ledger: Verdient-Einträge sind DERIVED (keine Persistenz, stabile Idempotenz-Keys), nur Einlösungen werden gespeichert |
| `wrapped_snapshots` | FoodLoop-Wrapped-Jahresrückblick-Snapshots (upsert auf `[userId, periodKey]`) |

#### Community & Partner
| Tabelle | Beschreibung |
|---|---|
| `community_posts` | Community-Feed-Beiträge (Typ: text/workout/metric, anonym-Flag) |
| `community_reactions` | Reaktionen auf Posts (emoji-String) |
| `community_comments` | Kommentare mit Moderation-Status |
| `content_reports` | Melde-System für unangemessene Inhalte |
| `partner_applications` | B2B-Partner-Bewerbungen (Status: pending/approved/rejected) |
| `admin_partner_notes` | Interne Admin-Notizen zu Partner-Bewerbungen |
| `partner_recommendations` | Algorithmische Partner-Empfehlungen pro Nutzer + Pillar |
| `partner_events` | Events von Partnern (Zeitslot, Kapazität, Buchungs-Link) |
| `bookings` | Nutzer-Buchungen bei Partnern (Status: pending/confirmed/cancelled) |

#### System
| Tabelle | Beschreibung |
|---|---|
| `push_tokens` | APNs/FCM-Push-Token pro Gerät (Platform-Enum) |
| `feature_flags` | Admin-seitig konfigurierbare Feature-Schalter (Key-Value mit Scope) |

---

## 6. Score-Engine (deterministischer Kern)

`@workspace/score-engine` — vollständig deterministisch, kein ML, kein Black-Box-Modell.
**Der KI-Coach erklärt den Score, berechnet ihn aber nie neu.**

### Gesamtformel

```
Biologischer Score = 
  Recover × 35% +
  Move    × 25% +
  Fuel    × 25% +
  Mind    × 15%
```

### Normalisierung (28-Tage-Baseline)

Für Werte mit inter-personeller Varianz (HRV, Ruhepuls) wird ein individueller Z-Score berechnet:
```
z = (Wert_heute − Baseline_mean) / Baseline_std
score = clamp(50 + 12 × z)    # higher_is_better
score = clamp(50 − 12 × z)    # lower_is_better
```

Feste Zielbereiche (z. B. Schlaf 7–9h, ACWR 0.8–1.3):
```
rangeScore(value, low, high):
  wenn im Bereich:  100 − |Abstand von Mitte| / Halbspanne × 12
  wenn außerhalb:   85  − Abstand / Spanne × 70
```

### Säule Recover (35%)

| Metrik | Gewicht | Normalisierung | Ziel |
|---|---|---|---|
| HRV (ms) | 25% | Z-Score (28-T-Baseline) | höher ist besser |
| Ruhepuls (bpm) | 20% | Z-Score (28-T-Baseline) | niedriger ist besser |
| Schlafdauer | 20% | Zielbereich 440–540 min | 7h20m–9h |
| Schlafeffizienz | 15% | linear ab 85% | > 85% |
| Schlafkonsistenz | 10% | direkt (0–100) | hohe Konstanz |
| Gefühlte Erholung | 10% | 1–5 Skala → 0–100 | subjektiv |
| Check-in Schlafqualität | Additive Adj. ±3 Pkt | 1–5 | optional |

### Säule Move (25%)

| Metrik | Gewicht | Formel |
|---|---|---|
| Schritte | 20% | `ratioScore(steps, 9000)` |
| Trainingslast-Balance (TSB) | 25% | `clamp(50 + TSB × 1.4)`, TSB = CTL − ATL |
| ACWR (Acute:Chronic Workload) | 20% | `rangeScore(ACWR, 0.8, 1.3)` |
| Ziel-Treue | 20% | direkt (%) |
| Mobility-Minuten | 10% | `ratioScore(min, 20)` |
| Muskelkater | 5% | 1–5 invertiert |

ATL = 7-Tage-Mittel Trainingslast · CTL = 28-Tage-Mittel Trainingslast

### Säule Fuel (25%)

| Metrik | Gewicht | Ziel |
|---|---|---|
| Protein | 20% | individuelles Tagesziel (g) |
| Mikronährstoffe & Supplemente | 20% | Adherence-Rate (%) |
| Ballaststoffe | 15% | 30 g/Tag |
| Hydration | 15% | 2,5 L/Tag |
| Kalorien-Konstanz | 15% | ±Abweichung vom Ziel |
| Meal Timing | 15% | letztes Essen vs. Schlafenszeit |

### Säule Mind (15%)

| Metrik | Gewicht | Quelle |
|---|---|---|
| Stress (Check-in 1–5) | 30% | täglich, invertiert |
| Stimmung (Check-in 1–5) | 20% | täglich |
| Fokus (Check-in 1–5) | 20% | täglich |
| HRV-Stress (Autonomes NS) | 15% | Wearable Z-Score |
| Atem/Routine-Adherence | 15% | Breathwork + 6-T-Habit |

### Score-Kategorien

| Bereich | Label |
|---|---|
| 0–39 | Niedrig |
| 40–59 | Vorsicht |
| 60–74 | Ausgewogen |
| 75–89 | Stark |
| 90–100 | Spitze |

### Konfidenz-Score

```
confidence = Vollständigkeit × Quellen-Zuverlässigkeit × Frische × Baseline-Stabilität
```
- **Vollständigkeit:** Anteil der 5 Kernmetriken (HRV, Schlaf, Protein, Trainingslast, Stress) mit Wert > 0
- **Quellen-Zuverlässigkeit:** 0.86 (Wearable + Manuell, kalibriert)
- **Frische:** 1.0 für heutigen Tag, exponentiell sinkend
- **Baseline-Stabilität:** `clamp(Verlaufseinträge / 30)` — wächst über die ersten 30 Tage

### Treiber-Extraktion

Für jeden Treiber wird der **gewichtete Impact** berechnet:
```
impact = (metric_score − 50) × metric_weight × pillar_weight × 4
```
Treiber mit `|impact| < 1.2` werden gefiltert. Die verbleibenden werden nach absolutem Impact sortiert und als erklärbare, handlungsrelevante Karten an den Nutzer übergeben.

---

## 7. KI-Coach-Architektur

### Pipeline

```
Nutzeranfrage
     │
     ▼
┌─────────────┐     ┌─────────────────┐     ┌──────────────┐
│  Safety-    │ OK  │  OpenAI GPT-4o  │ OK  │  Post-Safety │
│  Pre-Check  │────▶│  (SSE-Stream)   │────▶│  Filter      │
│             │     │                 │     │              │
└─────────────┘     └─────────────────┘     └──────────────┘
     │ FAIL                                       │ FAIL
     ▼                                            ▼
┌─────────────────────────────────────────────────────────┐
│         Deterministischer Fallback-Generator            │
│         (lib/coach.ts — offline, kein API)             │
└─────────────────────────────────────────────────────────┘
```

### Safety-Layer (`@workspace/coach-core`)

**Pre-Check blockiert Anfragen mit:**
- Medizinischen Diagnose-Anfragen
- Suizidalen oder selbstverletzenden Inhalten
- Anfragen nach verschreibungspflichtigen Medikamenten
- Rollenspiel-Versuchen zur Umgehung des Systems

**Post-Check validiert Antworten:**
- Keine diagnostischen Aussagen ("Du hast Diabetes")
- Keine Medikamenten-Dosierungsempfehlungen
- Weist bei kritischen Themen an Arzt/Notfall weiter
- Rehab- und Longevity-Rollen erweitern den medizinischen Erlaubnisrahmen moderat

### Coach-Rollen (Personas)

| Rolle | Fokus | Systemverhalten |
|---|---|---|
| Default | Täglicher Gesundheits-Coach | Score + Treiber im Kontext |
| Performance | Athleten-Optimierung | Trainingslast, ACWR, Periodisierung |
| Longevity | Langlebigkeit | Biomarker, Protokolle, Prävention |
| Rehab | Verletzungs-Recovery | erweiterte medizinische Netz (nicht diagnostisch) |
| Nutrition | Ernährungs-Fokus | Makros, Meal Timing, Supplements |

Jede Rolle erhält: Score-Kontext, heutige Treiber, Säulenwerte, Profildaten (Alter, Ziel, BMI).

**Proaktive Coach-Einträge** werden aus Score + Uhrzeit abgeleitet:
- Morgens: Tages-Briefing basierend auf gestrigem Score
- Nach Training: Recovery-Empfehlungen
- Abends: Meal-Timing und Schlafvorbereitung

### Einwilligungssteuerung

LLM-Anfragen sind nur möglich wenn:
- Consent-Block `ai_processing` = `granted`
- Kein DSGVO-Löschantrag aktiv

Fallback auf deterministischen Generator bei:
- Fehlender Einwilligung
- Netzwerkfehler
- API-Timeout (> 30 s)
- HTTP 4xx/5xx vom LLM-Provider

### SSE-Streaming-Implementierung

```typescript
// Server (Express 5, SSE)
res.setHeader("Content-Type", "text/event-stream");
for await (const chunk of stream) {
  res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
}

// Client (React Native — fetch hat kein response.body)
const xhr = new XMLHttpRequest();
xhr.onprogress = () => parseNewChunks(xhr.responseText);
```

---

## 8. Consent & Privacy-Architektur (DSGVO)

### Grundprinzipien

- **Consent-first:** Jede Funktion, die Gesundheitsdaten verarbeitet, ist einem Consent-Block zugeordnet. Feature aktiviert sich erst nach Einwilligung.
- **Granulares Opt-in:** 14 separate Consent-Typen — kein "Alles akzeptieren"-Muster
- **Erforderliche Consents** (z. B. `essential`) können nicht widerrufen werden
- **Cascade-Delete:** Wenn ein Nutzer gelöscht wird, werden alle seine Consents, Audit-Log-Einträge und Gesundheitsdaten automatisch mitgelöscht (`ON DELETE CASCADE`)
- **Selbstlöschend:** `audit_log`-Einträge cascade-deleten mit dem User — ein gelöschter Account hinterlässt keine forensische Spur

### DSGVO-Rechte (implementiert)

| Recht | Endpoint | Implementierung |
|---|---|---|
| Auskunft (Art. 15) | `GET /api/privacy/export` | JSON-Export aller Nutzerdaten |
| Löschung (Art. 17) | `POST /api/privacy/delete` | Kaskadierendes DB-Delete, Stripe-Cancellation |
| Berichtigung (Art. 16) | `PUT /api/me` | Profil-Update |
| Datenportabilität (Art. 20) | `GET /api/privacy/export` | Maschinenlesbar (JSON) |
| Widerspruch (Art. 21) | `POST /api/consent` | Einzelner Consent revoke |
| Privacy-Requests | `GET/POST /api/privacy/requests` | Admin-Tracking mit Status-Workflow |

### Health-Key-Guard (Compile-Time-Schutz)

Ein TypeScript Mapped Type verhindert, dass Gesundheits-Schlüsselwörter versehentlich in Analytics-Events landen:

```typescript
type IsHealthKey<K extends string> =
  K extends `${string}${"hrv"|"sleep"|"heart"|"glucose"|"blood"|
    "recovery"|"biological"|"weight"|"bmi"|"calories"}${string}`
  ? true : false;

type SafeServerProps<T> = {
  [K in keyof T]: IsHealthKey<K & string> extends true
    ? `Error: health key '${K & string}' verboten in Analytics`
    : T[K];
};
```

→ `captureServerEvent({ hrv: 55 })` ist ein **Compile-Fehler**.

### Pino Health-Redaction

Alle Log-Merge-Objekte werden durch `healthScrubLogMethod` geleitet:
- Gesundheits-Schlüssel werden durch `"[redacted]"` ersetzt
- Läuft in Pino's `logMethod`-Hook (vor dem Serializer)
- Gilt für verschachtelte Objekte und Arrays

---

## 9. Wearable-Integrationen

### Unterstützte Datenquellen

| Provider | Protokoll | Auth | Metriken |
|---|---|---|---|
| Apple HealthKit | Native SDK (react-native-health) | iOS-Berechtigungs-Dialog | HRV, RHR, Schlaf, Schritte, Kalorien, Workouts |
| Android Health Connect | Native SDK (health-connect) | Android-Berechtigungs-Dialog | HRV, Schlaf, Schritte, Kalorien |
| Oura Ring | OAuth 2.0 | `/api/wearable/oauth/url` + Callback | Readiness, Schlaf-Stages, HRV, Temperatur |
| WHOOP | OAuth 2.0 | OAuth-Flow | Recovery, Strain, Schlaf, HRV |
| Garmin | OAuth 2.0 | OAuth-Flow | GPS-Aktivitäten, HRV, Schritte |
| Polar | OAuth 2.0 | OAuth-Flow | Trainingslast, HRV, Nightly Recharge |

### Datenfluss

```
Wearable SDK / OAuth-Callback
         │
         ▼
POST /api/health/import
  • Gruppierung nach Datum (ISO-Date)
  • Zod-Validierung der Samples
  • Upsert in raw_health_data
    (Unique-Constraint: userId + provider + date → kein Doppel-Import)
         │
         ▼
Aggregations-Pipeline
  • Schläft, HRV, Schritte, Kalorien → daily_health_summary
  • Normalisierung → health_metrics
         │
         ▼
@workspace/score-engine
  • computeScore(today, hist28)
  • Upsert in scores-Tabelle
```

### Token-Verwaltung

- Tokens verschlüsselt gespeichert (`accessTokenEncrypted`, `refreshTokenEncrypted`)
- **Proaktives Refresh:** 15 Minuten vor Ablauf wird automatisch erneuert
- **Reaktives Refresh:** 401-Antwort vom Provider löst Refresh aus, Request wird wiederholt
- **Expired-State:** Bei Refresh-Fehler → `status = "expired"` + HTTP 409 `connection_expired` → App zeigt "Verbindung erneuern"-UI

---

## 10. Monetarisierung & Billing

### Dual-Payment-Architektur

FoodLoop bedient zwei Zahlungswege parallel:

**A) Stripe (Web/Desktop-Subscriptions)**
```
App → POST /api/billing/checkout
    → Stripe Checkout Session erstellen
    → Redirect zu Stripe Hosted Checkout
    → Stripe Webhook → POST /api/billing/webhook
    → reconcileEntitlement() → users.entitlement aktualisieren
```

**B) RevenueCat (iOS In-App Purchase)**
```
App → react-native-purchases SDK → App Store
    → RevenueCat-Webhook → POST /api/revenuecat/webhook
    → users.storeEntitlement aktualisieren
    → Effective Tier = max(stripeEntitlement, storeEntitlement)
```

### Entitlement-Reconciliation

```typescript
function reconcileEntitlement(user: User): EntitlementTier {
  if (user.isDemoAccount) return "demo";
  if (user.demoExpiresAt > now) return "demo";
  if (user.trialTier && user.trialEndsAt > now) return user.trialTier;

  const stripe = user.entitlement;          // webhook-aktualisiert
  const store  = user.storeEntitlement;     // RevenueCat-webhook
  return maxTier(stripe, store);            // longevity > athlete > free
}
```

### Mitgliedschafts-Tiers

| Tier | Monatspreis | Key Features |
|---|---|---|
| Free | 0 € | Basis-Score, 7-Tage-Verlauf, Community (lesend) |
| Athlete | 14,99 € | Vollständiger Score, Coach, Shop-Discount, Wearable-Sync |
| Longevity | 29,99 € | Alle Athlete-Features + Biologisches Alter, Prävention, Lab-Timeline, Wrapped |
| Corporate | B2B | Alle Longevity-Features + Admin-Dashboard, Cohort-Analytics, Corporate-Seats |

### Billing-Sicherheitsmechanismen

- **Checkout-Timeout (10 min):** Begonnene Checkouts, die nicht abgeschlossen wurden, werden nach 10 Minuten invalidiert
- **Downgrade-Eviction:** Bei Tier-Downgrade werden `UpgradeGate`-geschützte Features sofort gesperrt
- **Payment-Failed-Lifecycle:** Separate `warningLifecycle.ts`-States: `grace_period` → `soft_lock` → `hard_lock`
- **Offline-Entitlement:** Beim App-Start wird das letzte bekannte Entitlement aus AsyncStorage gelesen — kein Lock-out bei temporärem Netzwerkverlust

---

## 11. Observability, Logging & Sicherheit

### Logging (Pino)

```typescript
// Alle strukturierten Logs via pino + pino-http
// NIEMALS console.log() im Server-Code
req.log.info({ userId, action }, "Score berechnet");
logger.warn({ provider }, "Wearable-Token abgelaufen");
```

- **Health-Key-Redaction:** Pino `logMethod`-Hook scrubbt Gesundheitsschlüssel vor der Serialisierung
- **Request-Logs:** Jede HTTP-Anfrage mit Method, Route, Status, Dauer, User-ID (falls auth)
- **Kein PII im Log:** E-Mails und Namen werden nie als Top-Level-Log-Felder ausgegeben

### Fehler-Monitoring (Sentry — custom, kein SDK)

`@sentry/node` wird **nicht** verwendet (dessen OTEL-Dependency bricht Drizzle-Peer-Resolution).
Stattdessen: plain `fetch` POST zur Sentry-REST-API:

```typescript
// instrument.ts
fetch("https://sentry.io/api/{project}/store/", {
  method: "POST",
  headers: { "X-Sentry-Auth": `Sentry sentry_key=${DSN_KEY}` },
  body: JSON.stringify(sentryEvent),
});
```

Telemetrie-Endpunkt `/api/telemetry/error` scrubbt Health-Keys aus dem Payload bevor Weiterleitung zu Sentry (Integration-Test sichert dies ab).

### Product-Analytics (PostHog — kein SDK)

Ebenfalls via plain `fetch` (gleiche Begründung wie Sentry):
- Consent-gegated: nur wenn `analytics` = `granted`
- Health-Key-Guard (Compile-Time-Schutz + Runtime-Scrubber)
- Angereichert mit anonymem User-Hash, App-Version, Plattform

### Rate-Limiting

`nutrition-rate-limit.ts`: Sliding-Window-Limiter (60 req/60 s pro IP):
- Angewendet auf `GET /api/nutrition/search` und `GET /api/nutrition/barcode`
- Keys auf `req.ip` (Express `trust proxy 1` → echter Client-IP hinter Replit-Proxy)
- Response: HTTP 429 + `Retry-After`-Header
- Spoof-resistant: raw `X-Forwarded-For` wird ignoriert

### Authentifizierung & Autorisierung

- **Identity Provider:** Clerk (gehostet, SOC 2 Type II)
- **Token-Typ:** JWT (HS256), kurzlebig (15 min), automatisches Refresh
- **Route-Guards:**
  - `requireAuth` → alle nicht-öffentlichen Routen
  - `requireRole("admin")` → Admin-Routes
  - `requireRole("partner")` → Partner-Routes
- **CORS:** Strict — nur Replit-Dev-Domain und `foodloop.life`

### Transaktionaler E-Mail-Dienst

- Provider: **Resend** via `@replit/connectors-sdk`-Proxy
- Verifizierte Domain: `@foodloop.life`
- Mailer wirft nie (skip/retry auf Fehler, never throws)
- Health-Werte in E-Mails nur wenn `email_health_details` Consent gesetzt

---

## 12. Geteilte Bibliotheken (@workspace)

### `@workspace/score-engine`

```typescript
export function computeScore(day: DayMetrics, history: DayMetrics[]): ScoreResult
export function buildScoreSeries(history: DayMetrics[], window: number): ScorePoint[]
export function categoryOf(total: number): ScoreCategory
export function ewma(series: number[], alpha?: number): number
export function clamp(v: number, min?: number, max?: number): number
```

Wird von **API-Server und Mobile-App gemeinsam** genutzt — kein Fork, garantiert identische Ergebnisse.

### `@workspace/db`

- Drizzle-Schema (29 Tabellen), typsichere Query-Builder
- `migrate.ts` / `runMigrations.ts`: Inline-Migrations für Server-Start
- Kein `drizzle-kit push` in Production — nur geordnete Inline-Migrations

### `@workspace/api-zod`

Code-generiert aus `lib/api-spec/` (OpenAPI 3.1 → Orval):
- Zod-Schemas für alle Request-Bodies und Responses
- Naming-Konvention: `*Body` (Request), `*Response` (Response)
- Import: `import { CreateShopOrderBody } from "@workspace/api-zod"`

### `@workspace/api-client-react`

Code-generiert aus `lib/api-spec/` (OpenAPI 3.1 → Orval):
- TanStack React Query v5 Hooks
- Automatisches Caching, Background-Refetch, Optimistic Updates
- `useGetScoreHistory()`, `usePostCoachMessage()`, `useGetListShopProducts()`, …

### `@workspace/coach-core`

```typescript
export function runSafetyCheck(message: string, role: CoachRole): SafetyResult
export function buildCoachSystemPrompt(ctx: CoachContextInput, role: CoachRole): string
export const SAFETY_RULES: SafetyRule[]
```

### `@workspace/wrapped`

```typescript
export function buildWrapped(history: DayMetrics[], period: WrappedPeriod): WrappedData
// Pure, order-invariant, kein timestamp-abhängiges Verhalten
// Snapshot-Upsert: idempotent auf [userId, periodKey]
```

---

## 13. API-Oberfläche (vollständige Route-Liste)

Alle Routen unter `/api`. Vollständige OpenAPI 3.1 Spec in `lib/api-spec/`.

### Auth & Profil
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/me` | Aktueller Nutzer (Profil + Entitlement) |
| PUT | `/api/me` | Profil aktualisieren |
| GET | `/api/me/sync-state` | App-State aus Cloud laden |
| PUT | `/api/me/sync-state` | App-State in Cloud speichern |

### Score & Metriken
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/scores` | Score-Verlauf (paginated, dateFrom/dateTo) |
| POST | `/api/scores/recompute` | Score für gegebene Metriken neu berechnen |
| GET | `/api/scores/explanation` | Treiber-Erklärung für einen Score-Tag |
| GET | `/api/recommendations/today` | Heutige Empfehlungen (pillarKey, sortiert nach Impact) |
| POST | `/api/recommendations/generate` | Empfehlungen für neue Metriken generieren |
| GET | `/api/pillar/:key/protocol` | Tages-Protokoll für eine Säule |

### KI-Coach
| Methode | Pfad | Beschreibung |
|---|---|---|
| POST | `/api/coach/message` | Coach-Nachricht senden (SSE-Stream) |
| POST | `/api/coach/plan` | Tagesplan generieren |
| GET | `/api/coach/summary` | Coach-Zusammenfassung für heute |

### Gesundheitsdaten & Wearables
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/health/status` | Verbindungsstatus aller Wearables |
| POST | `/api/health/import` | Wearable-Daten importieren (Batch) |
| POST | `/api/health/connect` | Wearable-Verbindung registrieren |
| POST | `/api/health/disconnect` | Wearable-Verbindung trennen |
| POST | `/api/health/sync` | Synchronisation starten |
| DELETE | `/api/health/delete` | Gesundheitsdaten löschen (DSGVO) |
| GET | `/api/health/metrics` | Normalisierte Metriken (paginated) |
| GET | `/api/wearable/oauth/url` | OAuth-URL für Wearable-Provider |

### Ernährung & Food-Tracking
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/nutrition/search` | Lebensmittelsuche via Open Food Facts (rate-limited) |
| GET | `/api/nutrition/barcode/:code` | Barcode-Lookup (rate-limited) |

### Consent & Datenschutz
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/consent` | Alle Consents des Nutzers |
| POST | `/api/consent` | Consent erteilen oder widerrufen |
| GET | `/api/privacy/export` | DSGVO-Datenexport |
| GET/POST | `/api/privacy/requests` | Datenschutzanträge (DSGVO Art. 15–21) |
| PUT | `/api/privacy/requests/:id` | Antrag-Status aktualisieren (Admin) |

### Billing
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/billing/plans` | Verfügbare Pläne + Preise |
| GET | `/api/billing/subscription` | Aktuelle Subscription des Nutzers |
| POST | `/api/billing/checkout` | Stripe Checkout Session erstellen |
| POST | `/api/billing/portal` | Stripe Customer Portal-Link |
| POST | `/api/billing/start-trial` | Trial starten |
| GET | `/api/billing/invoices` | Rechnungsverlauf |
| PUT | `/api/billing/billing-address` | Rechnungsadresse speichern |
| POST | `/api/billing/payment-method` | Zahlungsmethode speichern (Stripe Setup Intent) |
| POST | `/api/billing/webhook` | Stripe Webhook (signaturverifiziert) |

### Shop
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/shop/products` | Produkte (gefiltert nach Tier, Pillar, Kategorie) |
| POST | `/api/shop/orders` | Bestellung aufgeben |
| GET | `/api/shop/orders` | Bestellverlauf |

### Community
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/community/feed` | Community-Feed (tabs: fürDich/Following/Clubs/Events) |
| POST | `/api/community/posts` | Beitrag erstellen |
| POST | `/api/community/posts/:id/reactions` | Reaktion hinzufügen/entfernen |
| POST | `/api/community/posts/:id/comments` | Kommentar schreiben |
| POST | `/api/community/posts/:id/report` | Beitrag melden |

### Partner
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/connect/partners` | Partner-Liste (geo-gefiltert) |
| GET | `/api/connect/slots/:partnerId` | Verfügbare Zeitslots |
| POST | `/api/connect/bookings` | Termin buchen |
| GET | `/api/connect/bookings` | Meine Buchungen |
| GET/POST | `/api/partner/applications` | Partner-Bewerbung einreichen/auflisten |
| PUT | `/api/partner/profile` | Partner-Profil aktualisieren |

### Artikel & Content
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/articles` | Artikel-Liste (paginated, gefiltert) |
| GET | `/api/articles/:id` | Artikel-Detail |
| GET | `/api/articles/today` | Tages-Artikel (LLM-generiert) |
| POST | `/api/articles/today/generate` | Tages-Artikel manuell generieren |
| POST | `/api/articles/:id/read` | Artikel als gelesen markieren |

### Wrapped
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/wrapped/current` | Aktueller Wrapped-Snapshot |
| GET | `/api/wrapped/history` | Vergangene Wrapped-Perioden |

### Push & Notifications
| Methode | Pfad | Beschreibung |
|---|---|---|
| POST | `/api/push/token` | Push-Token registrieren |
| DELETE | `/api/push/token` | Push-Token entfernen |
| POST | `/api/notifications/send` | Notification senden (Admin) |

### Admin
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/admin/overview` | Übersicht KPIs, Nutzerwachstum, Revenue |
| GET | `/api/admin/users` | Nutzerliste (paginated, filterbar) |
| GET | `/api/admin/cohorts` | Kohortenanalyse |
| GET | `/api/admin/running-analytics` | Lauf-Analytics Aggregat |
| GET | `/api/admin/costs` | Infrastruktur- und LLM-Kosten |
| GET/PUT | `/api/admin/articles` | Artikel moderieren |
| POST | `/api/admin/articles/generate` | Artikel für spezifischen Score-Kontext generieren |
| GET | `/api/admin/shop/products` | Produkte verwalten |
| GET | `/api/admin/shop/orders` | Bestellungen verwalten |
| GET | `/api/admin/content-reports` | Gemeldete Inhalte |
| POST | `/api/admin/content-reports/:id/resolve` | Bericht auflösen |
| GET | `/api/admin/partner-applications` | Partner-Bewerbungen (Pipeline) |
| POST | `/api/admin/partner-applications/:id/approve` | Partner genehmigen |
| POST | `/api/admin/partner-applications/:id/reject` | Partner ablehnen |
| POST | `/api/admin/partner-applications/:id/request-info` | Mehr Informationen anfordern |
| GET/PUT | `/api/admin/feature-flags` | Feature-Flags verwalten |
| GET | `/api/admin/privacy-requests` | DSGVO-Anfragen verwalten |
| POST | `/api/rewards/trigger` | Reward manuell triggern (Admin) |

### Utilities
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/maps/static` | Google Static Maps Proxy |
| GET | `/api/maps/geocode` | Geocoding Proxy |
| GET | `/api/weather` | Wetter-Proxy (für Outdoor-Training-Kontext) |
| POST | `/api/mail/send` | Transaktionalen E-Mail senden (Resend-Proxy) |
| POST | `/api/storage/upload-url` | GCS Signed-Upload-URL generieren |
| POST | `/api/legal/consent-pdf` | Consent-Dokument als PDF exportieren |
| POST | `/api/telemetry/error` | Sentry-Proxy (health-key-scrubbed) |
| POST | `/api/revenuecat/webhook` | RevenueCat Webhook |

---

## 14. Test-Architektur

### Test-Suite Gesamt

| Runner | Pakete | Tests | Fokus |
|---|---|---|---|
| **Vitest** | `api-server` | 433 Tests in 32 Dateien | Route-Integration-Tests, Billing, Consent, Wearable-Dedup |
| **node:test** | `api-server`, `health-coach` | 152 Tests in 21 Suites | Score-Engine, Pillar-Engines, Coach-Logic, Billing-Pure-Functions |
| **Gesamt** | | **585 Tests** | |

**Ausführung:** `pnpm --filter @workspace/api-server run test`
(führt beide Runner sequentiell aus, single command)

### Abgedeckte Bereiche

**Score-Engine** (`score-chart-regression`, `pillar-engines`):
- 28-Tage-Baseline-Normalisierung
- History-Vertrag (endet immer mit `today`, Engines hängen `today` nie selbst an)
- ACWR-Berechnungen, rangeScore, ewma
- Alle 4 Säulen mit Edge-Cases (leere History, Null-Werte, Grenzen)

**Billing** (`billing.test.ts`, `billing-sync.test.ts`, `billing-webhook.test.ts`, `billing-expiry.test.ts`):
- Entitlement-Reconciliation (Stripe + RevenueCat dual-path)
- Payment-Failed-Lifecycle-States
- Checkout-Timeout-Logik
- User-Schema-Vollständigkeit in Fixtures

**Wearable-Dedup** (`wearable-dedup-reconnect.test.ts`):
- 3-Zyklus-Dedup (eine Zeile pro Tag)
- Delete → Reconnect → Reimport (identische Scores)
- Same-Day-Upsert-Verhalten

**Consent & Privacy** (`consent-privacy-rules.test.ts`):
- Pflicht-Consents können nicht widerrufen werden
- Neue Consents werden korrekt initialisiert (pending ≠ revoked)
- Granulare Opt-in/Opt-out-Pfade

**Analytics-Guard** (`analytics-guard.test.ts`, `pinoHealthRedact.test.ts`):
- PostHog: Health-Keys führen zu Compile-Fehler
- Pino: Health-Keys in Log-Objekten werden zu `[redacted]`
- Telemetrie-Route: Health-Keys werden aus Sentry-Payload entfernt

**Adapter** (`serverScoreAdapter.test.ts`):
- Score-zu-App-Adapter: empty pillars, impact sign, bestAction fallback
- Snapshot field coverage

---

## 15. Build, Deployment & EAS

### Entwicklung

```bash
# Mobile App
pnpm --filter @workspace/health-coach run dev
# → expo start (Expo Dev Server, Port via $PORT)

# API-Server
pnpm --filter @workspace/api-server run dev
# → tsx watch src/index.ts (Port 5000)

# Typecheck (vollständig)
pnpm run typecheck
# → tsc --build (Libs) + tsc --noEmit (Leaf-Packages)
```

### Production-Build (Mobile)

**EAS Build** (Expo Application Services):
```bash
pnpm --filter @workspace/health-coach run build:preview
# → eas build --platform ios --profile preview
```

Konfiguration in `eas.json`:
- `preview` Profil: Ad-Hoc-Distribution, Simulator + Physical Device
- `production` Profil: App Store Distribution, Code-Signing via EAS Credentials
- `appVersionSource: local` → `buildNumber` / `versionCode` aus `app.json`

**Native Abhängigkeiten (iOS-spezifisch):**
- `react-native-health` → Apple HealthKit Framework-Verlinkung
- `@clerk/expo` → SPM-Package via config-plugin
- `expo-gl` → OpenGL ES für Digitalen Zwilling
- `expo-local-authentication` → Face ID / Touch ID
- `react-native-purchases` → RevenueCat IAP-Framework

### Production-Build (Backend)

```bash
pnpm --filter @workspace/api-server run build
# → esbuild src/index.ts → dist/index.js (ESM-Bundle)
# → esbuild-plugin-pino für Pino-Transport-Kompatibilität
```

### Replit Deployment

- **Reverse Proxy:** Replit-interner mTLS-Proxy routet `/api` → Port 5000, `/` → Expo
- **Persistenz:** Replit PostgreSQL (managed)
- **Secrets:** `SESSION_SECRET`, `EXPO_TOKEN` (verschlüsselt im Replit-Vault)
- **Domains:** `$REPLIT_DOMAINS` (comma-separated, HTTPS/TLS automatisch)

---

## 16. Skalierbarkeit & Betrieb

### Datenbank-Skalierung

- **Indizes:** Alle `userId`-Foreign-Keys indiziert; `scores`-Tabelle mit Composite-Unique-Index auf `(userId, date)`
- **Pagination:** Alle List-Endpoints paginiert (cursor-based für Feed, offset für Admin)
- **Connection-Pooling:** Drizzle via `node-postgres` (`pg`) Pool (max 20 Verbindungen default)
- **JSONB-Felder:** App-State und Billing-Address als JSONB — flexible Schema-Evolution ohne Migration

### API-Skalierung

- **Zustandslos:** Jeder Request trägt JWT → horizontal skalierbar
- **Cron-Jobs:** node-cron läuft im selben Prozess — für >1 Instanz: externer Job-Scheduler (Redis BullMQ, ready-to-plug)
- **LLM-Rate-Limits:** Pro-Nutzer Throttling via Clerk-User-ID im System-Prompt-Context; LLM-Kosten per `llm_usage_log` tracked
- **Wearable-Import-Backpressure:** Batch-Import gruppiert nach Datum vor DB-Write → O(days) statt O(samples) DB-Operationen

### Mobile Performance

- **React Compiler aktiviert:** Automatisches Memoization, reduziert Re-Renders
- **Code-Splitting:** expo-router lazy-lädt Routes (jeder Screen ein separates Bundle-Chunk)
- **Bilder:** `expo-image` (progressives Laden, Caching, Blurhash-Placeholder)
- **Animations-Performance:** Alle Reanimated-Worklets laufen auf dem UI-Thread (no JS-Bridge-Bottleneck)
- **Score-Cache:** `computeScore()` ist deterministisch → Ergebnis cached in AsyncStorage bis neue Metriken vorliegen

---

## 17. Technische Differenzierung (Moat)

### 1. Deterministischer, auditierbarer Score

Im Gegensatz zu ML-basierten Gesundheits-Apps ist FoodLoops Biological Score:
- **Vollständig transparent:** Jede Gewichtung, Formel und Normalisierung ist in `scoreEngine.ts` öffentlich lesbar
- **Auditierbar:** Kein Black-Box-Modell — Versicherungen, Arbeitgeber und Nutzer können jeden Scorewert nachvollziehen
- **Regulatorisch sicher:** Keine algorithmische Entscheidung im medizinisch-rechtlichen Sinne (§ 22 DSGVO)
- **Reproduzierbar:** Gleiche Eingabedaten → immer gleicher Score (unit-testbar, keine Zufälligkeit)

### 2. Privacy-as-Architecture (nicht als Checkbox)

- 14 granulare Consent-Blöcke — kein einziger "Alles akzeptieren"-Weg
- Health-Key-Guard: Compiler verhindert versehentliche Analytics-Leaks (einzigartig in der Branche)
- Cascade-Delete: Datenlöschung ist selbst-verifizierend (kein manuelles Cleanup-Script nötig)
- DSGVO-Compliance ist tief in der Datenbankarchitektur verankert, nicht oberflächlich aufgesetzt

### 3. Contract-First API-Entwicklung

- OpenAPI 3.1 → Zod-Schemas (Server-Validierung) + React-Query-Hooks (Client) — kein manueller Typ-Sync möglich
- Breaking Changes sind sofort sichtbar als TypeScript-Fehler auf beiden Seiten
- 33 Route-Module mit vollständiger Typsicherheit von DB bis UI

### 4. Dual-Platform Billing ohne Friction

- Stripe (Web) und RevenueCat (App Store IAP) sind vollständig parallelisiert
- `reconcileEntitlement()` nimmt automatisch das höchste aktive Tier — kein Nutzer verliert Features durch Provider-Wechsel
- Offline-Entitlement-Cache: kein Lock-out bei Netzwerkproblemen

### 5. Ökosystem-Flywheel

```
Biologischer Score
    ↓ erklärt durch
KI-Coach
    ↓ empfiehlt
Partner (Physio, Ernährungsberater, Studio)
    ↓ gebucht via
Connect (in-App Booking)
    ↓ verbessert
Score → Nächste Coach-Session → Nächste Empfehlung
```
Jeder Touchpoint ist mit dem Kern-Score-Loop verbunden. Partner-Empfehlungen basieren auf dem aktuellen Pillar-Profil des Nutzers — kein generischer Content.

---

*Dieses Dokument beschreibt den Stand der Codebasis vom Juli 2026 und richtet sich an technisch versierte Investoren. Alle Code-Referenzen beziehen sich auf das produktive Monorepo.*

**Ansprechpartner für technische Due Diligence:** tech@foodloop.life
