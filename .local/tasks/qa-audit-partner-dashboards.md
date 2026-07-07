# QA-Audit Partner-Dashboard

## What & Why
Das FoodLoop Partner-Dashboard (Landing, Rollen-Dashboards, Management-Bereiche) soll komplett durchgeklickt werden, um tote Buttons, kaputte Links und falsche Umleitungen nach den zuletzt gemergten Änderungen zu finden und zu beheben.

## Done looks like
- Landing-Page (`/`) lädt korrekt, alle CTAs (u. a. Richtung `/partner/apply`, `/sign-in`) führen zum richtigen Ziel.
- `Sign In` / `Sign Up` (`/sign-in`, `/sign-up`) funktionieren und leiten nach Erfolg korrekt weiter.
- Onboarding-Flow (`/partner/apply`, `/partner/status`) ist vollständig durchklickbar ohne Sackgassen.
- Rollen-spezifische Dashboards (`/gym`, `/runclub`, `/physio`) laden korrekt und der Rollen-Switcher im Header wechselt zuverlässig zwischen ihnen.
- Management-Bereiche (`Buchungen` → `/partner/bookings`, `Mein Profil` → `/partner/profile`, `Admin` → `/admin`) sind erreichbar und alle darin enthaltenen Buttons/Formulare funktionieren.
- Header-Auth-Controls (`Anmelden`/`Abmelden`) verhalten sich korrekt je nach Login-Status.
- Gefundene tote Buttons/falsche Umleitungen sind bei kleinem Scope direkt gefixt, sonst klar dokumentiert.
- Ein kurzer Ergebnisbericht liegt am Ende vor.

## Out of scope
- Neue Partner-Features.
- Backend-Änderungen jenseits dessen, was zur Behebung eines toten Buttons nötig ist.

## Steps
1. **Landing & Auth prüfen** — Landing-CTAs, Sign-In/Sign-Up-Flows und Header-Auth-Controls durchklicken.
2. **Onboarding-Flow prüfen** — `/partner/apply` und `/partner/status` end-to-end durchlaufen.
3. **Rollen-Dashboards & Role-Switcher prüfen** — `/gym`, `/runclub`, `/physio` öffnen und den Role-Switcher im Header testen.
4. **Management-Bereiche prüfen** — Buchungen, Profil und internen Admin-Bereich (`/admin`) durchklicken, inkl. aller Formulare/Aktionen darin.
5. **Fixes & Report** — Eindeutige, kleine Bugs direkt fixen; größere Probleme dokumentieren. Abschließend kurzen Bericht liefern.

## Relevant files
- `artifacts/partner-dashboards/src/App.tsx`
- `artifacts/partner-dashboards/src/components/layout.tsx`
