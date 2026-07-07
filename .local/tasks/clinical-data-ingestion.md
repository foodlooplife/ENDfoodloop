# Echte Klinik-Daten-Ingestion (CGM, Laborwerte, EKG)

## What & Why
Der Investor-Deck verspricht echte klinische Daten als Input fürs Digital Twin: **CGM-Glukose**, **quartalsweise Bluttests/DNA**, **KardiaMobile 6-Kanal-EKG** und Smart-Scale-Werte. Heute ist die Lab Timeline rein **deterministisch generiert** (mulberry32-Wobble um Ziel-Trends) und die manuelle Labor-Eingabe in der App ist **nur lokal** — sie landet nicht in der Server-Health-Pipeline. Im Backend fehlt Glukose komplett im kanonischen Metrik-Vokabular, und es gibt keinen Pfad für Laborwert-Upload/-Eingabe.

Ziel: aus „Demo-Werten" echte, persistierte, einwilligungsgesteuerte Ingestion machen — manuell + datei-/API-basiert — sodass eingegebene/importierte Werte real durch die bestehende Health-Pipeline laufen und in der Timeline erscheinen.

*(Die physische Hardware selbst — Sensoren, EKG-Gerät, Waage — ist kein Software-Task. Geplant wird die Ingestions-, Speicher-, Consent- und Anzeige-Seite.)*

## Done looks like
- Nutzer können **echte Laborwerte manuell erfassen** (z. B. Vitamin D, LDL, hs-CRP, Nüchternglukose) und diese werden über die Server-Health-Pipeline persistiert (nicht nur lokal) und in der Lab Timeline als „Meine Laborwerte" gegen die Demo-Reihe gezeigt.
- Nutzer können eine **Labor-PDF/-Datei hochladen** (über den bestehenden Storage-Upload-Pfad); die Datei wird gespeichert und der Eingabe zugeordnet (Parsing kann zunächst manuell-assistiert sein — Datei + manuell bestätigte Werte).
- **CGM-Glukose** ist als kanonische Metrik end-to-end vorhanden: Schema, Normalisierung (inkl. mmol/L→mg/dl), Tages-Aggregation und Anzeige; mindestens manuelle Eingabe, plus Scaffolding für einen CGM-Provider (Dexcom/Abbott) nach dem bestehenden Wearable-OAuth-Muster.
- **EKG/Herz-Messwerte** können als Einzelmessung erfasst/gespeichert und in der Timeline angezeigt werden (z. B. Ruhe-EKG-Kennwerte als Datenpunkt; Datei-Upload analog Labor).
- Jede Quelle ist **consent-gated** (vorhandenes Consent-Modell) und respektiert das Privacy-Center; nichts wird ohne Einwilligung importiert.
- Die Lab Timeline unterscheidet klar **echte vs. Demo-Werte** und Aktionen↔Trend-Verknüpfungen bleiben funktionsfähig.

## Out of scope
- Vollautomatisches, robustes PDF-Parsing beliebiger Laborberichte (zunächst Upload + manuell bestätigte Werte; echtes OCR/Parsing kann Folgearbeit sein).
- Physische Hardware/Geräte-Firmware.
- Veränderung der Biological-Score-Gewichte; neue Metriken dürfen den Score nur über die bestehende, dokumentierte Pipeline beeinflussen (sonst rein informativ).

## Steps
1. **Kanonische Glukose-Metrik (Server)** — `blood_glucose` ins kanonische Vokabular, `SPECS` (Einheit mg/dl, Aggregation), `canonicalMetricFor` (erkennt „glucose/cgm") und Einheiten-Konvertierung mmol/L→mg/dl aufnehmen; DB-Schema (Health-Metrics + Tages-Summary) erweitern.
2. **Manuelle Laborwert-Eingabe persistieren** — Den vorhandenen lokalen `addLabEntry`-Pfad so umbauen, dass er über die Server-Import-Route schreibt; einen Provider „manual_lab"/„user_entry" einführen, damit Einträge in `healthMetrics` landen und in `dailyHealthSummary`/Timeline auftauchen.
3. **Datei-/PDF-Upload für Labor & EKG** — Den bestehenden Storage-Upload-Pfad (wie bei der Foto-Analyse) für Laborberichte/EKG-Dateien nutzen; Datei speichern, Eintrag verknüpfen, Werte vom Nutzer bestätigen lassen.
4. **CGM-Provider-Scaffolding** — Einen Dexcom/Abbott-Provider nach dem bestehenden Wearable-OAuth-Muster (signierter State, Callback, Import-Pipeline) anlegen und CGM-Rohsamples auf `blood_glucose` mappen; ohne Keys sauberer No-Op/Reconnect-Pfad.
5. **App-UI & Consent** — Lab-Timeline-Screen um echte Eingabe/Upload/CGM-Verbindung erweitern, echte vs. Demo klar trennen, alle Pfade an die passenden Consent-Blöcke koppeln und im Privacy-Center sichtbar machen.
6. **Tests** — Server-Route-/Normalisierungs-Tests (Glukose inkl. Einheiten-Konvertierung), Consent-Gating greift, manuelle Einträge persistieren und erscheinen in der Timeline; Demo-Werte bleiben unangetastet, wenn echte vorhanden sind.

## Relevant files
- `artifacts/health-coach/lib/labTimeline.ts`
- `artifacts/health-coach/app/lab-timeline.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/consentGates.ts`
- `artifacts/api-server/src/lib/health/normalize.ts`
- `artifacts/api-server/src/routes/wearableOAuth.ts`
- `artifacts/api-server/src/routes/healthData.ts`
- `lib/db/src/schema/healthMetrics.ts`
- `lib/db/src/schema/dailyHealthSummary.ts`
- `lib/db/src/schema/rawHealthData.ts`
- `lib/db/src/schema/consents.ts`
