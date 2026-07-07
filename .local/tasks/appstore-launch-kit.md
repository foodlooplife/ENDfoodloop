# App-Store-Launch-Paket

## What & Why
FoodLoop hat EAS-Builds, aber kein vollständiges Einreichungs-Paket für den App Store. Diese Aufgabe macht die App tatsächlich einreichbar: TestFlight-Auslieferung, App-Privacy-Angaben („Nutrition Labels"), Store-Screenshots, Metadaten und eine klare Review-Checkliste – damit eine erste Version an Tester und in die App-Store-Review gehen kann.

## Done looks like
- `eas submit` ist für iOS produktiv lauffähig: die Submit-Konfiguration ist dokumentiert und die nötigen Platzhalter sind klar erklärt (Apple ID, ASC App ID, Team ID), inkl. Schritt-für-Schritt zum TestFlight-Upload.
- Eine vollständige, ausfüllbare Vorlage der App-Privacy-Angaben („Privacy Nutrition Labels") existiert, abgestimmt auf die tatsächlich erhobenen/verarbeiteten Datenarten (Gesundheitsdaten, Standort, Identifikatoren, Käufe) und die Consent-Logik der App.
- App-Store-Metadaten sind als Entwurf vorbereitet: Name, Untertitel, Beschreibung (DE), Keywords, Support-/Marketing-URL, Kategorie, Altersfreigabe.
- Eine Screenshot-Strategie liegt vor: welche Screens in welchen Pflicht-Geräteklassen, plus reproduzierbare Anweisung, wie sie aus einem Build erzeugt werden.
- Eine Pre-Submission-Review-Checkliste (Demo-Account/Review-Hinweise, Datenschutzerklärung erreichbar, „Account löschen"-Pfad vorhanden, IAP-Angaben) ist dokumentiert.
- `EAS_BUILD.md` ist auf den vollständigen Build→TestFlight→Review-Ablauf erweitert.

## Out of scope
- Anlegen echter Apple-/App-Store-Connect-Accounts oder Eintragen echter Credentials/Secrets (macht der Nutzer; wir liefern die Vorlagen und Anleitung).
- Tatsächliches Drücken von „Submit for Review" (manueller Schritt des Nutzers).
- Google-Play-Einreichung (iOS-first; optional separat).
- Marketing-Website oder neue Rechtsdokumente (Datenschutzerklärung existiert bereits serverseitig).

## Steps
1. **Submit-/TestFlight-Pfad fertigstellen** — Die iOS-Submit-Konfiguration und den TestFlight-Upload-Ablauf vollständig dokumentieren; klar markieren, welche Werte der Nutzer einträgt und wie.
2. **App-Privacy-Labels** — Eine vollständige Datenarten-/Zweck-Matrix erstellen, die zur realen Datenverarbeitung und Consent-Logik passt, als ausfüllbare Vorlage für App Store Connect.
3. **Store-Metadaten (DE)** — Name, Untertitel, Keywords, Beschreibung, URLs, Kategorie und Altersfreigabe als Entwurf vorbereiten.
4. **Screenshot-Plan** — Pflicht-Geräteklassen und die zu zeigenden Schlüssel-Screens festlegen und eine reproduzierbare Erzeugungs-Anleitung dokumentieren.
5. **Review-Checkliste** — Review-Account/Notizen, Account-Löschpfad, Datenschutz-Link, IAP-/Abo-Angaben und HealthKit-Begründung in einer Pre-Submission-Checkliste zusammenführen.
6. **Build-Doku aktualisieren** — Alles in `EAS_BUILD.md` (bzw. einem klar verlinkten Launch-Dokument) zusammenziehen.

## Relevant files
- `artifacts/health-coach/eas.json:45-66`
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/app.json:1-107`
- `.github/workflows/eas-preview-build.yml`
- `artifacts/api-server/src/routes/privacy.ts`
- `artifacts/api-server/src/routes/legal.ts`
