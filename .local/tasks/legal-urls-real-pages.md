# Echte Datenschutz- & AGB-Seiten verlinken

## What & Why
Die App verwendet aktuell Platzhalter-URLs (`foodloop.life/datenschutz`, `foodloop.life/agb`) in `constants/legal.ts`. Beim Onboarding und im Privacy Center werden diese Links dem Nutzer angezeigt — sie müssen auf echte, erreichbare Seiten zeigen.

## Done looks like
- `EXPO_PUBLIC_PRIVACY_URL` und `EXPO_PUBLIC_TERMS_URL` sind als Env-Variablen hinterlegt
- Die App liest sie aus und zeigt die richtigen URLs an (kein Fallback auf Platzhalter-Domains)
- Onboarding-Screen und Privacy Center öffnen die Links korrekt im System-Browser
- Gibt es noch keine echten Seiten, werden einfache statische HTML-Seiten (Datenschutz + AGB) im api-server unter `/legal/privacy` und `/legal/terms` ausgeliefert, und die Env-Vars zeigen darauf

## Out of scope
- Rechtliche Ausarbeitung der Texte (Platzhalter-Texte sind OK)
- Mehrsprachigkeit (nur Deutsch)

## Steps
1. **Statische Legal-Seiten im API-Server** — Zwei einfache deutsche HTML-Seiten unter `GET /legal/privacy` und `GET /legal/terms` im api-server ausliefern (minimaler Datenschutz- und AGB-Text mit FoodLoop-Branding).
2. **Env-Vars setzen** — `EXPO_PUBLIC_PRIVACY_URL` und `EXPO_PUBLIC_TERMS_URL` als Replit-Env-Vars auf die api-server-Pfade setzen (z. B. `https://$REPLIT_DEV_DOMAIN/legal/privacy`).
3. **App-Code prüfen** — `constants/legal.ts` bereits korrekt mit Env-Var-Fallback; sicherstellen dass der Fallback nur greift wenn die Env-Var nicht gesetzt ist, und keine Platzhalter-Domain nach außen gelangt.

## Relevant files
- `artifacts/health-coach/constants/legal.ts`
- `artifacts/api-server/src/routes/`
- `artifacts/health-coach/app/onboarding.tsx`
