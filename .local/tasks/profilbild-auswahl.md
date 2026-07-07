# Profilbild auswählen & anzeigen

## What & Why
Nutzer sollen ein Profilfoto aus der Galerie oder Kamera wählen können. Das Foto ersetzt dann die Initialen-Avatare im Profil-Screen und im Today-Header. Das Datenfeld `imageUri` existiert bereits in `HealthProfile` und wird schon über `mergeHealthProfile` persistiert — nur die UI fehlt.

## Done looks like
- Im Profil-Screen: Tipp auf den Avatar öffnet ein Action-Sheet („Foto aufnehmen" / „Aus Galerie wählen" / „Foto entfernen").
- Nach Auswahl wird das Bild sofort als kreisrunder Avatar angezeigt (kein Initials-Fallback mehr, solange ein Foto gesetzt ist).
- Im Today-Screen oben rechts: zeigt das Profilfoto anstelle des Initialen-Kreises, wenn eines gesetzt ist; Initiale bleibt Fallback.
- Das Foto überlebt App-Neustart (wird über `mergeHealthProfile` / AsyncStorage persistiert).
- Fehlende Kamera-/Galerie-Berechtigung → klare Fehlermeldung, kein Crash.
- Web-Fallback: Galerie-Auswahl über `expo-image-picker` (kein native Action-Sheet), kein Kamera-Support auf Web.

## Out of scope
- Upload auf einen Server oder CDN — es bleibt ein lokaler URI.
- Zuschneiden / Bearbeiten des Fotos nach Auswahl.
- Avatar im Coach-Chat oder Partner-Screens.

## Steps
1. **expo-image-picker einbinden** — Paket als Dependency ergänzen, iOS Usage-String (`NSPhotoLibraryUsageDescription`, `NSCameraUsageDescription`) in `app.json` eintragen, Android-Permissions prüfen.

2. **Avatar-Komponente** — Neue kleine `ProfileAvatar`-Komponente (`components/ProfileAvatar.tsx`): erhält `imageUri?`, `initials`, `size`, `style`; zeigt `Image` wenn URI gesetzt, sonst Initialen-Circle. Monochrom, kein Hue.

3. **Foto-Picker-Logik im Profil-Screen** — Tipp auf den Avatar im Profil-Screen (`app/(tabs)/profile.tsx`) öffnet `Alert.alert`-Action-Sheet mit den drei Optionen. Nach Auswahl wird `mergeHealthProfile({ imageUri })` aufgerufen; Entfernen setzt `imageUri: undefined`.

4. **Avatar im Today-Header tauschen** — Im Today-Screen (`app/(tabs)/index.tsx`) die bestehende Initialen-`Pressable` durch `<ProfileAvatar>` ersetzen, die `profile.healthProfile?.imageUri` liest.

5. **Typecheck & Smoke-Test** — `pnpm --filter @workspace/health-coach run typecheck` muss sauber durchlaufen; keine Runtime-Fehler auf Web-Fallback.

## Relevant files
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/app.json`
