# FHIR-Export-Mapping

## What & Why
Das Dokument (Kap. 14.2) sieht FHIR als Export- und Interoperabilitätsstandard vor — nicht als internes Datenmodell. FoodLoop behält sein performantes internes Canonical Model, bietet aber zusätzlich einen FHIR-nahen Export für Partner/Interoperabilität an.

## Done looks like
- Für die im Dokument gelisteten Objekte existiert ein Mapping auf FHIR-nahe Ressourcen (Kap. 14.2):
  - `health_observation` → `Observation` (HRV, Gewicht, Blutwerte, SpO2, Glukose etc.)
  - `workout/session` → Activity-relevante Observation/Procedure-Struktur
  - `user_profile` → `Patient` (Identitätsdaten strikt getrennt, nur für berechtigte Exporte)
  - `recommendation_event` → CarePlan/ServiceRequest-nahe Struktur (nur mit klarer Kennzeichnung, keine impliziten medizinischen Behauptungen)
- Der bestehende DSGVO-Export (`GET /export`) bekommt eine optionale FHIR-Bundle-Variante, die zusätzlich zum bisherigen JSON-Export angeboten wird — der bisherige Export bleibt unverändert nutzbar.
- Identitätsdaten (`Patient`-Ressource) sind im Export klar von reinen Gesundheitswerten getrennt, konsistent mit der bestehenden Pseudonymisierungs-Praxis.
- Es gibt keine impliziten medizinischen Diagnose-Aussagen im Export — reine Datenrepräsentation, keine Neuinterpretation.

## Out of scope
- Vollständige FHIR-Server-Konformität (Such-API, `$everything`-Operation, SMART-on-FHIR-Auth) — nur das Ressourcen-Mapping für Export/Interoperabilität, wie im Dokument als Minimalanforderung beschrieben.
- Echte Partneranbindung an ein FHIR-Endpunkt (kein aktueller B2B-Bedarf dafür bekannt); dieser Task liefert nur das Mapping/den Export selbst.

## Steps
1. **FHIR-Mapping-Modul** — Reine Mapping-Funktionen (Canonical Model → FHIR-nahe JSON-Struktur) für Observation, Patient und Recommendation/CarePlan implementieren, ohne das interne Datenmodell zu verändern.
2. **Export-Erweiterung** — Bestehenden DSGVO-Export um einen optionalen `format=fhir`-Parameter erweitern, der das gemappte Bundle statt (oder zusätzlich zu) dem bisherigen JSON liefert.
3. **Tests** — Mapping-Funktionen anhand von Demo-/Testdaten testen (korrekte Ressourcen-Struktur, keine Vermischung von Identitäts- und Gesundheitsdaten).

## Relevant files
- `artifacts/api-server/src/routes/privacy.ts`
- `lib/db/src/schema/healthMetrics.ts`
- `lib/db/src/schema/users.ts`
