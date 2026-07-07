# Echte Cloud-Sync & Backup der Nutzerdaten

## What & Why
Heute liegt der gesamte vom Nutzer eingegebene Zustand (Check-ins, geloggte Mahlzeiten/Foodlogs, Hydration/Supplemente, Gewicht, Workouts/Runs, Protokoll-Abschlüsse, Rewards-Einlösungen, Reise, Rehab, Coach-Memory u. a.) nur lokal in AsyncStorage. Bei Neuinstallation, Gerätewechsel oder Verlust ist alles weg, und ein zweites Gerät hat nichts. Diese Aufgabe sichert den echten Nutzerzustand serverseitig pro authentifiziertem Konto und stellt ihn geräteübergreifend wieder her – ohne die deterministische Score-Berechnung zu verändern.

## Done looks like
- Eingeloggte Nutzer bekommen ihren App-Zustand serverseitig pro Konto gespeichert und beim Login auf einem neuen/zurückgesetzten Gerät wiederhergestellt.
- Sync läuft im Hintergrund (z. B. beim App-Start, nach Änderungen, beim Vordergrund) und überlebt App-Neustart und Neuinstallation.
- Der Biological Score wird weiterhin lokal deterministisch aus den Daten berechnet; Sync transportiert nur den Zustand, niemals einen abweichenden Score.
- Konflikte (zwei Geräte) werden mit einer klaren, dokumentierten Regel aufgelöst (z. B. „neueste Änderung gewinnt" pro Datensatz), ohne stilles Datenverlieren.
- Offline funktioniert die App unverändert; Änderungen werden bei nächster Verbindung synchronisiert und scheitern niemals lautlos.
- Demo-/abgemeldeter Modus bleibt wie heute rein lokal; nur eingeloggte Nutzer synchronisieren.

## Out of scope
- Wearable-Roh-Import-Pipeline (bereits vorhanden) und die serverseitige Health-Summary/Score-Pipeline – die bleiben unberührt.
- Echtzeit-Kollaboration / Live-Sharing zwischen Nutzern.
- Verschlüsselungs-/Schlüsselverwaltung über das hinaus, was Auth + Transport bereits bieten.
- Migration historischer Demo-Daten als „echte" Nutzerdaten.

## Steps
1. **Sync-Vertrag definieren** — Im OpenAPI-Spec Endpunkte für das Lesen/Schreiben des nutzereigenen App-Zustands (versioniert, pro Konto, mit Zeitstempeln für Konfliktlösung) festlegen und die Client-/Zod-Helfer generieren.
2. **Server-Persistenz** — DB-Schema + Routen, die den App-Zustand strikt nur für den authentifizierten Nutzer speichern/zurückgeben (analog zum bestehenden `/me`- und Privacy-Muster, inkl. Audit/Consent-Konformität).
3. **Client-Sync-Schicht** — Im FoodLoop-Context die lokale Persistenz um eine Server-Sync-Schicht erweitern: hochladen bei Änderungen, herunterladen/zusammenführen beim Login/Start, mit der definierten Konfliktregel.
4. **Konflikt- & Offline-Verhalten** — Zusammenführen pro Datensatz, Offline-Queue und Wiederholung implementieren, sodass nichts lautlos verloren geht und der Score nach dem Merge korrekt nachrechnet.
5. **Lösch-/Reset-Kohärenz** — Sicherstellen, dass „Account löschen" und Demo-Reset auch den serverseitigen Sync-Zustand konsistent behandeln.
6. **Tests** — Round-Trip- und Konflikt-Tests (lokal↔Server), die belegen, dass Wiederherstellung den Score reproduziert und kein Datenverlust auftritt.

## Relevant files
- `artifacts/health-coach/context/FoodLoopContext.tsx:407-408,534,913-1135`
- `artifacts/health-coach/lib/serverScoreAdapter.ts`
- `artifacts/api-server/src/routes/me.ts`
- `artifacts/api-server/src/routes/privacy.ts`
- `artifacts/api-server/src/routes/scores.ts`
- `artifacts/api-server/src/lib/auth.ts`
- `lib/db/src/index.ts`
- `lib/db/src/schema/scores.ts`
- `lib/api-spec/openapi.yaml`
