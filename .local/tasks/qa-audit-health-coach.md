# QA-Audit Health-Coach App

## What & Why
Nach zahlreichen zuletzt gemergten Features soll die komplette FoodLoop-App (Health-Coach, Expo) durchgeklickt und auf tote Buttons, kaputte Navigation und falsche Umleitungen geprüft werden. Ziel ist ein sauberer, konsistenter Klickpfad ohne Sackgassen.

## Done looks like
- Jede Tab-Route (`/`, `/loop`, `/twin`, `/discover`, `/shop`, `/profile`) lädt fehlerfrei und alle sichtbaren Buttons/Links darauf führen zu einem sinnvollen Ziel.
- Alle über Push erreichbaren Screens (u. a. `/pillar/[key]`, `/score-detail`, `/checkin`, `/breathwork`, `/focus`, `/rehab`, `/recovery`, `/membership`, `/pricing`, `/product/[id]`, `/checkout/address`, `/checkout/payment`, `/community`, `/connect`, `/connect-compose`, `/connect-profile/[id]`, `/challenge/[id]`, `/settings/payment`, `/notifications`, `/wallet`, `/lab-timeline`, `/face-scan`, `/onboarding`, `/(auth)/index`, `/(auth)/reset-password`) wurden geöffnet und ihre Buttons/Zurück-Navigation verifiziert.
- Die QuickAddFAB und alle Pillar-Karten navigieren korrekt zum jeweiligen Ziel.
- Gefundene tote Buttons, fehlerhafte Links oder falsche Umleitungen sind entweder direkt behoben (bei kleinen, eindeutigen Fixes) oder klar dokumentiert (Screen, Element, erwartetes vs. tatsächliches Verhalten), falls die Behebung größeren Scope hätte.
- Ein kurzer Ergebnisbericht (welche Screens geprüft wurden, was gefunden/behoben wurde) liegt am Ende vor.

## Out of scope
- Neue Features oder Redesigns.
- Backend-/API-Server-Änderungen, außer sie sind zwingend nötig, um einen toten Button zu reparieren.
- Visuelles Polishing, das keine Funktionsprobleme betrifft.

## Steps
1. **Tab-Navigation prüfen** — Alle sechs Haupt-Tabs öffnen, jeden sichtbaren Button/Link antippen, sicherstellen, dass jede Aktion zum erwarteten Screen/Modal führt und "Zurück" funktioniert.
2. **Push-Screens & Deep-Flows prüfen** — Jeden Screen aus der Liste oben über seinen echten Einstiegspunkt (nicht direkt per URL) erreichen, alle Buttons/Formulare/CTAs durchklicken (inkl. Checkout-Flow, Onboarding, Auth, Settings).
3. **Globale Komponenten prüfen** — QuickAddFAB auf allen Tabs, Pillar-Karten (`fuel`, `move`, `mind`, `recover`), Coach-Einstieg, Notification-Icons.
4. **Fixes & Report** — Eindeutige, kleine Bugs (falscher Route-Name, fehlender onPress, kaputter Link) direkt fixen; alles andere mit genauer Fundstelle dokumentieren. Abschließend kurzen Bericht liefern.

## Relevant files
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
