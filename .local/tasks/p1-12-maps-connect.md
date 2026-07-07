# Google Maps für Connect ("Near You")

## What & Why
Connect empfiehlt Partner (Gyms, Run Clubs, Physios, Coaches). Mit Karten + Standort wird daraus ein echtes "In der Nähe"-Erlebnis: Kartenansicht, Distanz und standortbasierte Empfehlungen.

## Done looks like
- Im Connect-Bereich gibt es eine Kartenansicht mit Partnern in der Nähe und Distanzangaben.
- Standortsuche/„Near You" funktioniert (mit Standort-Berechtigung); die bestehende Partner-Rangfolge (schwächster Pillar via `loopMatch`) bleibt erhalten und wird um Nähe ergänzt.
- Karten-/Geocoding-Aufrufe laufen über einen serverseitigen Proxy mit Key aus Secrets.
- `pnpm --filter @workspace/health-coach run typecheck` ist grün.

## Out of scope
- Buchungssystem-Integrationen (Calendly/Cal.com/Mindbody) — spätere Phase.
- Kalender-Sync.

## Steps
1. **Maps-Setup** — Google-Maps-Key per `environment-secrets`; Karten-Komponente in der App einbinden (siehe `expo`-Skill).
2. **Standort & Distanz** — Standort-Berechtigung + Distanzberechnung zu Partnern; "Near You"-Sortierung ergänzen.
3. **Kartenansicht** — Partner als Marker; Tap → Partnerprofil; Listen-/Kartenumschaltung im Connect-Tab.
4. **Server-Proxy** — Geocoding/Places serverseitig kapseln, Key nicht im Client.

## Architectural notes
- Strikt monochrome Apple-Optik auch für die Karte (replit.md).
- Standort ist sensibel: nur mit Berechtigung, im Web/Preview sauber degradieren.

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/app/partner/[id].tsx`
- `artifacts/api-server/src/routes/index.ts`
