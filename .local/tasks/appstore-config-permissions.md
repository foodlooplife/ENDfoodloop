# App-Store Konfiguration & Berechtigungen

## What & Why
Die native FoodLoop-App (Expo, `artifacts/health-coach`) hat mehrere konkrete App-Store-Blocker in der Build-Konfiguration und bei iOS-Berechtigungen. Ohne diese kann kein gültiger Build hochgeladen oder die Review bestanden werden. Diese Aufgabe macht die App technisch einreichbar.

## Done looks like
- App lässt sich als gültiger Production-Build (EAS) erzeugen, ohne Konfigurationsfehler.
- iOS-Build trägt eine Build-Nummer, Android eine versionCode; beide sind sauber an die Version 1.0.0 gekoppelt.
- Standort-Funktion fragt mit einer korrekten, deutschsprachigen Berechtigungsbegründung an (keine Review-Ablehnung mehr wegen fehlendem Usage-String).
- Kamera- und Health-Berechtigungen bleiben mit ihren bestehenden Begründungen erhalten und konsistent.
- EAS-Submit-Konfiguration ist so vorbereitet, dass nur noch echte Apple-/Store-IDs eingetragen werden müssen (klar markierte Felder, keine kaputten Platzhalter).

## Out of scope
- Tatsächliches Hochladen in App Store Connect (braucht die Apple-Developer-Zugangsdaten des Nutzers).
- App-Store-Texte, Screenshots, Icon/Splash-Design (eigene Aufgaben).
- Neue Features.

## Steps
1. **Versionierung** — Build-Nummer (iOS) und versionCode (Android) in der App-Konfiguration ergänzen und mit der App-Version verknüpfen.
2. **Standort-Berechtigung** — Den fehlenden iOS-Usage-String für Standortzugriff (When-In-Use) mit klarer deutscher Begründung ergänzen, passend zur bestehenden Standort-Nutzung; Android-Pendant prüfen.
3. **Berechtigungs-Audit** — Sicherstellen, dass jede tatsächlich genutzte Berechtigung (Kamera, Health, Standort) eine korrekte Begründung hat und keine ungenutzte Berechtigung deklariert ist.
4. **EAS-Submit vorbereiten** — Submit-Profil so strukturieren, dass die einzutragenden Apple-/Store-IDs eindeutig benannt und dokumentiert sind; keine irreführenden Dummy-Werte.
5. **Verifizieren** — Production-Build-Konfiguration prüfen (Typecheck + sauberer Bundle/Prebuild), damit kein Konfigurationsfehler vor dem Upload auftaucht.

## Relevant files
- `artifacts/health-coach/app.json`
- `artifacts/health-coach/eas.json`
- `artifacts/health-coach/hooks/useUserLocation.ts`
