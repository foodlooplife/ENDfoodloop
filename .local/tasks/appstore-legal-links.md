# Datenschutz & AGB in der App

## What & Why
Apple verlangt für die Review einen sichtbaren Link zur Datenschutzerklärung (bei der Registrierung und in der App) sowie üblicherweise Nutzungsbedingungen. Diese fehlen aktuell im Sign-up- und Profil-Screen. Ohne sie droht eine Review-Ablehnung. Diese Aufgabe macht die rechtlichen Hinweise sichtbar und zugänglich.

## Done looks like
- Beim Registrieren (Sign-up) sieht der Nutzer einen klaren Hinweis mit antippbaren Links zu Datenschutzerklärung und AGB.
- Im Profil/Privacy Center sind Datenschutzerklärung und AGB jederzeit erreichbar.
- Links öffnen die Dokumente verlässlich (In-App-Browser oder externer Browser), kein toter Button.
- Sprache und Stil sind deutsch, monochrom und passen zum bestehenden Design.

## Out of scope
- Verfassen/juristische Prüfung der Rechtstexte selbst (kommt vom Nutzer/Anwalt). Es werden konfigurierbare URLs verwendet; bis echte URLs vorliegen, wird eine klar gekennzeichnete Platzhalter-URL genutzt.
- Cookie-/Consent-Banner (App nutzt das bestehende granулare Consent-Center).

## Steps
1. **Zentrale Quelle** — Die URLs für Datenschutz und AGB an einer Stelle konfigurierbar machen (leicht später austauschbar).
2. **Sign-up** — Unter dem Registrieren-Button einen Pflicht-/Hinweistext mit den beiden Links einfügen, design-konform.
3. **Profil/Privacy Center** — Eigene, gut auffindbare Einträge „Datenschutzerklärung" und „Nutzungsbedingungen" ergänzen, die die Dokumente öffnen.
4. **Verifizieren** — Auf iOS-Layout (390px) prüfen, dass beide Links funktionieren und nichts abgeschnitten ist.

## Relevant files
- `artifacts/health-coach/app/sign-up.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
