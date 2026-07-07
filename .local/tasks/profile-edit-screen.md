# Profil bearbeiten — Edit-Screen

## What & Why
Nutzer können ihr Profil aktuell nur über „Onboarding erneut starten" ändern. Es fehlt ein dedizierter Edit-Screen, der alle wichtigen Profilfelder direkt zugänglich macht — ohne den gesamten Onboarding-Fluss zu wiederholen.

## Done looks like
- Auf dem Profil-Tab erscheint ein „Bearbeiten"-Button neben dem Profilkopf (Bleistift-Icon)
- Dieser öffnet `/profile-edit` als modalen Stack-Screen
- Nutzer können folgende Felder bearbeiten und speichern:
  - **Name** (`profile.displayName`)
  - **Stadt** (`profile.city`)
  - **Primäres Ziel** (`profile.primaryGoal`) — Auswahl per Chip-Grid (wie im Onboarding)
  - **Trainingslevel** (`profile.trainingLevel`) — Segment-Auswahl
  - **Ernährungsstil** (`profile.dietaryStyle`) — Chip-Auswahl
  - **Geburtstag** (`healthProfile.dateOfBirth`) — Datumsfeld
  - **Geschlecht** (`healthProfile.gender`) — Segment-Auswahl
  - **Körpergröße** (`healthProfile.body.heightCm`) — Zahlenfeld
  - **Körpergewicht** (`healthProfile.body.weightKg`) — Zahlenfeld
- Änderungen werden via `updateProfile()` und `updateHealthProfile()` direkt in den Context geschrieben und in AsyncStorage persistiert
- Score-Engine bleibt unberührt (HealthProfile ist Context/Defaults only, nie Score-Input)
- Streng monochromes Design passend zum App-Stil, kein Onboarding-Stepper-Layout

## Out of scope
- Medizinische Felder (Verletzungen, Erkrankungen, Allergien) — bleiben im Onboarding
- Ernährungsdetails (Mahlzeitenanzahl, Fasten, etc.)
- Trainingsdetails (Sportarten, Equipment)
- E-Mail/Passwort ändern — wird von Clerk verwaltet
- Profilfoto — bereits direkt auf dem Profil-Tab per Avatar-Tap editierbar

## Steps
1. **Route registrieren** — Neue Datei `app/profile-edit.tsx` anlegen, im Root `_layout.tsx` als modaler Stack-Screen eintragen (analog zu `checkin`, `protocol/[id]`).

2. **Edit-Screen UI** — Formular mit den genannten Feldern in Sections aufteilen: „Persönlich" (Name, Stadt, Geburtstag, Geschlecht), „Fitness" (Ziel per Chip-Grid, Trainingslevel), „Körper" (Größe, Gewicht), „Ernährung" (Ernährungsstil). Monochrome Card-Layouts, `Field`-Komponente aus `components/onboarding/parts` wiederverwenden wo passend.

3. **Save-Logik** — Beim Tippen auf „Speichern" (Header-Button): `updateProfile()` mit den geänderten `UserProfile`-Feldern aufrufen, `updateHealthProfile()` mit den geänderten `HealthProfile`-Feldern. Danach modal schließen.

4. **Einstiegspunkt im Profil-Tab** — Bleistift-Icon-Button neben dem Profilkopf einfügen, der via `router.push("/profile-edit")` zum neuen Screen navigiert.

## Relevant files
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts:125-260`
- `artifacts/health-coach/components/onboarding/parts.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/lib/demoData.ts`
