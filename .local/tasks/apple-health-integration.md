# Apple Health Integration

## What & Why
Verbinde FoodLoop nach aktiver Zustimmung des Nutzers mit Apple Health / HealthKit, lese die Gesundheitsdaten aus, normalisiere und speichere sie (on-device + Backend), und lasse sie in die bestehenden FoodLoop-Scores (Biological Score + Recover/Move/Fuel/Mind) und den Tagesplan einfließen. Apple Health wird damit von einer reinen Datenquelle zur realen Grundlage des FoodLoop-„Health Operating Systems" — statt der bisher rein deterministischen Demo-Daten.

Voller Umfang (vom Nutzer gewählt): App-seitige HealthKit-Anbindung **und** Backend mit Datenbank, Server-Sync, Verschlüsselung-in-Transit/at-rest, Consent-Gating und Audit-Logs.

## Wichtige Rahmenbedingungen (zwingend beachten)
- **HealthKit läuft nur auf einem echten iPhone in einem nativen Build (Expo Dev Build / EAS).** Es funktioniert NICHT in der Replit-Vorschau, nicht in Expo Go und nicht auf Web. Die App muss deshalb sauber abfangen: auf Web / Expo Go / Nicht-iOS / wenn `isHealthDataAvailable()` false ist → transparent auf die bestehende deterministische Demo-Datenbasis zurückfallen, damit die App im Vorschaufenster weiter lauffähig bleibt. Diese Funktion ist im Replit-Preview nicht verifizierbar; Verifikation erfolgt über Typecheck, sauberen Bundle-Lauf und einen iPhone-Dev-Build.
- HealthKit-Anbindung über eine RN/Expo-HealthKit-Bibliothek **mit Expo-Config-Plugin** (Dev-Build-tauglich). Config-Plugin + iOS-Entitlements + Usage-Description-Strings (`NSHealthShareUsageDescription`) müssen in der App-Config ergänzt werden.
- **Es existiert heute keine Nutzer-Authentifizierung.** Für die Backend-Anbindung eine geräте-/installations-gebundene anonyme Nutzerkennung verwenden (z. B. persistente Device-ID in AsyncStorage, an jeden API-Call mitgegeben). Eine echte Login-/Account-Auth ist NICHT Teil dieser Aufgabe.
- Strikt monochrom (schwarz-weiß), deutsche UI, Apple-Qualität (Glas/Blur, hohe Typografie) wie im Rest der App. Keine neuen Farbakzente.
- **Keine medizinischen Aussagen / Diagnosen.** Nur sichere Formulierungen („dein Trend zeigt", „könnte auf erhöhte Belastung hinweisen", „FoodLoop empfiehlt", „ersetzt keine medizinische Beratung"). Die bestehende Coach-Safety-Schicht weiterverwenden, nicht umgehen.
- Sensible Kategorien (Blutzucker, Blutdruck, Zyklus, EKG, Labor, sexuelle Aktivität) dürfen nur nach **separatem, explizitem Zusatz-Consent** angefragt werden — niemals im Standard-Permission-Block.
- **Determinismus-Vertrag beibehalten:** `history` endet IMMER mit `today` als letztem Element; Engines hängen `today` nie erneut an und schließen `today` aus Baselines aus, die gegen `today` verglichen werden. Reale HealthKit-Tage müssen in dieselbe `DayMetrics`-Form gebracht werden, ohne diesen Vertrag zu brechen.

## Done looks like
- Im Onboarding gibt es einen hochwertigen „Apple Health verbinden"-Flow (Erklär-Screen mit transparenter Liste der genutzten Datentypen, Buttons „Apple Health verbinden" / „Vielleicht später"), der den nativen HealthKit-Permission-Dialog auslöst.
- Nach Zustimmung liest FoodLoop die HealthKit-Daten (MVP-Metriken zuerst), erstellt einen ersten 30-Tage-Baseline-Report („Apple Health verbunden. FoodLoop hat deine letzten 30 Tage analysiert …") und zeigt Schlafschnitt, Ø-HRV, Ruhepuls, Aktivitätsniveau, Trainingsfrequenz, Datenqualität und nächste beste Handlung.
- Die realen Metriken fließen in die bestehenden Scores ein: Recover/Move/Fuel/Mind und der Biological Score rechnen sich aus echten Daten neu, der Tagesplan/Empfehlungen aktualisieren sich nach jeder relevanten Synchronisierung.
- Sync funktioniert: Initial-Sync (30 Tage Aktivität/Schlaf/HRV/HR, 90 Tage Workouts, aktuelle Körperwerte), Daily-Sync beim App-Öffnen, Observer-/Anchored-Sync für neue Samples; Daten werden dedupliziert (per Sample-UUID) und normalisiert (UTC, Quelle/Gerät, Qualitäts-Score, Apple-Watch > manuelle Eingaben).
- Daten werden im Backend persistiert (siehe Datenmodell) und mit der anonymen Gerätekennung verknüpft; Übertragung per TLS, Speicherung verschlüsselt at-rest (Replit-Managed-Postgres-Default), jede sensible Operation im Audit-Log.
- Ein Datenschutz-/Verwaltungs-Bereich (im bestehenden Privacy Center / Profil) zeigt: Verbunden/Nicht verbunden, letzter Sync, freigegebene Datentypen, „Jetzt synchronisieren", „Berechtigungen verwalten", „Verbindung trennen", „Importierte Apple-Health-Daten löschen" und Daten-Export.
- Saubere Error-States: HealthKit nicht verfügbar, Berechtigung abgelehnt, nur teilweise Berechtigung, keine Daten, Sync fehlgeschlagen, fehlende HRV/Schlafdaten — jeweils mit klarer, nicht-blockierender Erklärung (z. B. „Recovery Score noch nicht vollständig, weil HRV fehlt — Schlafdauer/Schritte/Check-ins zählen weiter.").
- Auf Web/Expo Go/Nicht-iOS bleibt die App voll lauffähig und fällt sichtbar-ehrlich auf die Demo-Datenbasis zurück.

## Out of scope
- Echte Nutzer-Accounts / Login-Auth (anonyme Geräte-ID genügt).
- Google Fit / Health Connect (Android) und andere Wearable-Anbieter.
- Stress als direkter Apple-Health-Wert (bleibt abgeleitet aus HRV/Schlaf/Ruhepuls/Check-in).
- Infrastruktur-Compliance jenseits der App: echtes EU-Region-Hosting, rollenbasierte Zugriffskontrolle auf Org-Ebene und Zertifizierungen sind Deployment-/Infrastruktur-Themen — hier nur als Konfigurations-/Dokumentations-Hinweis behandeln, nicht selbst bauen.
- Erweiterte Datentypen über die MVP-Liste hinaus (SpO2-Trends, Körpertemperatur, Ernährung aus Apple Health, Wasser/Koffein, Blutzucker, Blutdruck, Zyklus, EKG, Labor) nur als zweite Ausbaustufe, sofern verfügbar — Diagnose/Interpretation darüber bleibt out of scope.

## Steps
1. **Datenbank-Schema (Backend-Fundament)** — Postgres provisionieren (DATABASE_URL) und in `lib/db` die Tabellen `health_connections`, `health_metrics`, `daily_health_summary`, `score_inputs` und `scores` als Drizzle-Tabellen + Insert-Schemas + Typen anlegen (je eigene Datei, aus `schema/index.ts` re-exportiert), inkl. Dedup-Schlüssel (Sample-UUID/external_id), Zeitzonen-/UTC-Felder, Quelle/Gerät, Qualitäts-Score und Verknüpfung über die anonyme Gerätekennung. Per `push` migrieren.

2. **API-Vertrag + Server-Routen** — In `lib/api-spec/openapi.yaml` Endpunkte für Verbindungsstatus, Batch-Sync (normalisierte Samples + Dedup), Tages-Zusammenfassung/Scores, Trennen, Löschen und Export definieren; Codegen ausführen. Im `api-server` die Routen mit Zod-Validierung (aus dem Spec generiert), `req.log`-Logging, Upsert/Dedup-Logik, Audit-Log-Schreibung und Consent-Gating (sensible Kategorien nur mit Zusatz-Consent) implementieren.

3. **HealthKit-Client-Service (iOS-App)** — HealthKit-Bibliothek mit Expo-Config-Plugin einrichten (Plugin, Entitlements, `NSHealthShareUsageDescription`). Zentralen Service bauen mit Authorization-Request, Verfügbarkeits-/Berechtigungs-Prüfung, Fetch-Funktionen für die MVP-Metriken (Schritte, Workouts, aktive Energie, Schlafanalyse, Herzfrequenz, Ruhepuls, HRV, Atemfrequenz, VO2max, Gewicht), Observer-/Anchored-Queries für neue Samples, Normalisierung in das `DayMetrics`-Schema und sichere Übertragung ans Backend (anonyme Geräte-ID). Plattform-Guards: außerhalb iOS-Dev-Build sauberer Fallback.

4. **Onboarding „Apple Health verbinden"** — Neuer Onboarding-Schritt/Screen mit Erklär-Text, transparenter Datentyp-Liste, separatem Block für sensible Kategorien (Zusatz-Consent), Buttons „Verbinden"/„Später", Verbindungs-Erfolg, Sync-Fortschritt und erstem Baseline-Report. In den bestehenden Onboarding-Flow (Ziel → Datenquellen → Privatsphäre → Baseline) einfügen.

5. **Scores & Tagesplan aus realen Daten** — In `FoodLoopContext` die reale HealthKit-Datenbasis (Initial + Daily + Observer-Sync) anstelle der Demo-`DayMetrics` einspeisen, ohne den Determinismus-/History-Vertrag zu brechen; Demo-Daten als Fallback erhalten. Score-Engine und Empfehlungs-/Tagesplan-Logik nach jedem relevanten Sync neu rechnen lassen; fehlende Metriken transparent in Datenqualität/Konfidenz abbilden.

6. **Privacy & Verwaltung** — Im bestehenden Privacy Center / Profil einen „Apple Health"-Bereich ergänzen: Verbindungsstatus, letzter Sync, freigegebene Datentypen, „Jetzt synchronisieren", „Berechtigungen verwalten", „Verbindung trennen", „Importierte Daten löschen" (löscht Backend-Daten via API + Audit-Log) und Daten-Export. Consent-Texte und Sicherheits-Formulierungen Apple-konform.

7. **Error-States & Sync-Robustheit** — Alle definierten Fehlerfälle als ruhige, monochrome, nicht-blockierende UI umsetzen; Sync-Retry/Dedup absichern; sicherstellen, dass partielle Berechtigungen und fehlende Sensoren (kein Wearable) die App nicht brechen und der Score mit reduzierter Konfidenz weiterläuft.

8. **Zweite Ausbaustufe (sofern Zeit/Daten vorhanden)** — Erweiterte Datentypen (SpO2, Körpertemperatur, Ernährung/Wasser/Koffein aus Apple Health, sowie sensible Kategorien hinter Zusatz-Consent) ergänzen, jeweils mit Verfügbarkeits-Guard und ohne medizinische Interpretation.

## Relevant files
- `artifacts/health-coach/lib/types.ts:11-41`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/recommendations.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app.json`
- `artifacts/health-coach/package.json`
- `lib/db/src/schema/index.ts`
- `lib/db/src/index.ts`
- `lib/db/drizzle.config.ts`
- `lib/api-spec/openapi.yaml`
- `lib/api-spec/orval.config.ts`
- `artifacts/api-server/src/app.ts`
- `artifacts/api-server/src/routes/index.ts`
- `artifacts/api-server/src/routes/health.ts`
