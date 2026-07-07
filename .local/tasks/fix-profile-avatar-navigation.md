# Initialen-Avatar navigiert zu Profil & Einstellungen

## What & Why
Ein Tipp auf den Initialen-Avatar oben rechts im Homescreen soll zuverlässig Profil & Einstellungen öffnen. Aktuell schlägt die Navigation fehl, weil `/(tabs)/profile` im `NativeTabLayout` (aktiv auf iOS 26+ mit Liquid Glass) gar nicht deklariert ist — nur im `ClassicTabLayout` existiert der Screen als versteckter Tab (`href: null`). Der Screen wird also je nach iOS-Version nicht gefunden.

## Done looks like
- Tipp auf die Initialen oben rechts im Homescreen öffnet zuverlässig Profil & Einstellungen — auf allen Plattformen und iOS-Versionen
- Der Screen öffnet sich als Push-Screen (nicht als Tab-Wechsel), was sich natürlicher anfühlt
- Die Tab-Leiste ist während Profil & Einstellungen nicht sichtbar (voller Screen oder Modal-Stil)
- Zurück-Navigation kehrt zum Homescreen zurück

## Out of scope
- Inhaltliche Änderungen am Profil/Einstellungen-Screen selbst
- Dark Mode oder Design-Änderungen

## Steps
1. **Profile-Screen aus der Tab-Gruppe herauslösen** — Die Datei `app/(tabs)/profile.tsx` als eigene Route außerhalb der Tabs zugänglich machen (z. B. `app/profile.tsx` oder als Modal im Root-Layout), damit sie über `router.push("/profile")` von überall erreichbar ist und unabhängig von NativeTabs / ClassicTabs funktioniert. Dabei darauf achten, dass alle existierenden Links auf `/(tabs)/profile` entsprechend aktualisiert werden.

2. **Avatar-Navigation aktualisieren** — In `app/(tabs)/index.tsx` die `navigate("/(tabs)/profile")`-Aufrufe des Pressable um den Avatar auf den neuen Pfad umstellen. Gleiches für etwaige andere Stellen im Codebase, die auf `/(tabs)/profile` zeigen.

3. **NativeTabs-Deklaration bereinigen** — Den `profile`-Eintrag aus dem `ClassicTabLayout` (`href: null`) entfernen, da der Screen nicht mehr Teil der Tab-Gruppe ist. Sicherstellen, dass kein Typecheck-Fehler entsteht.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx:433-458`
- `artifacts/health-coach/app/(tabs)/_layout.tsx:211-213`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
