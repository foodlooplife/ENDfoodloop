# Kalender-Integration

## What & Why
Im Bauplan (Kap. 10, „Maps, Calendar, Notifications und Deep Links") ist Kalender als echte Integration vorgesehen. Aktuell ist Kalender nur ein „Bald"-Platzhalter in den verbundenen Apps. Nutzer sollen Buchungen und Fokus-/Tagesablauf-Fenster mit einem Tap in ihren Gerätekalender übernehmen können.

## Done looks like
- Aus einer bestätigten Buchung kann der Termin mit einem Tap in den Gerätekalender übernommen werden (Titel, Zeit, Ort/Adresse, Dauer).
- Relevante Fenster des Tagesablaufs (z. B. Trainingsfenster, Fokus-Fenster) lassen sich optional als Kalendereintrag hinzufügen.
- Berechtigungen werden sauber abgefragt; bei Verweigerung/Web gibt es einen klaren Fallback (z. B. .ics/Hinweis), kein toter Button.
- Der „Bald"-Platzhalter im Connected-Apps-Screen ist durch echte Funktion oder einen eindeutig deaktivierten Zustand ersetzt.

## Out of scope
- Zwei-Wege-Sync mit Google/Outlook-Cloud-Kalendern.
- Automatisches Anlegen ohne Nutzeraktion.

## Steps
1. **Kalender-Capability** — Geräte-Kalender-Zugriff (expo-calendar o. ä.) mit Permission-Flow und Web-/Verweigerungs-Fallback einbauen.
2. **Buchung → Kalender** — In Buchungsbestätigung/Gebucht-Liste eine „Zum Kalender hinzufügen"-Aktion mit korrekten Termindaten.
3. **Tagesablauf → Kalender** — Optionales Hinzufügen einzelner Tagesablauf-Fenster vom Today-Screen.
4. **Platzhalter ersetzen** — Connected-Apps-„Bald"-Eintrag für Kalender funktionsfähig machen oder eindeutig deaktivieren.

## Relevant files
- `artifacts/health-coach/app/connected-apps.tsx`
- `artifacts/health-coach/app/book.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/lib/dailyPlan.ts`
