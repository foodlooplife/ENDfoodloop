# Auth E2E auf echtem Gerät verifizieren

## What & Why
Signin, SSO und Logout müssen auf physischen iOS-Geräten zuverlässig funktionieren. Regressions auf Device fallen im Simulator nicht auf — diese Task verifiziert den gesamten Auth-Flow und behebt alle gefundenen Brüche, bevor die App in den Store kommt.

## Done looks like
- Signin (E-Mail/Passwort + Google/Apple SSO) funktioniert auf iOS ohne Weißbildschirm oder Hänger
- Logout löscht Session vollständig; beim erneuten Öffnen landet man auf Onboarding, nicht auf einer gesperrten Seite
- Abgelaufene Sessions (Token expired) führen zum Redirect auf Login, nicht zu einem leeren Screen
- Tiefer Link nach Login (`/run/active`, `/pillar/recover` etc.) landet auf dem richtigen Screen
- Typecheck sauber; kein neuer Console-Error auf Device

## Out of scope
- Biometrie / FaceID-Login (zukünftiger Task)
- Android-spezifische OAuth-Flows

## Steps
1. **Auth-Flow auf Device durchspielen** — Manuell: Signup → Onboarding → App → Logout → Login via E-Mail, Login via Apple SSO, Login via Google SSO. Alle Pfade auf einem physischen iPhone (EAS Preview Build via `pnpm --filter @workspace/health-coach run build:preview`).
2. **Session-Expiry-Handling** — Simulieren eines abgelaufenen Clerk-Tokens (manuell via Clerk Dashboard revoken); sicherstellen, dass `useAuth` + expo-router `Stack.Protected` den Nutzer auf Login leitet ohne App-Crash.
3. **Deep-Link nach Login** — Einen geschützten Deep-Link (z.B. `/pillar/recover`) ohne aktive Session aufrufen; nach Login muss die App auf den ursprünglichen Zielscreen navigieren.
4. **Fehler beheben** — Alle gefundenen Brüche im Clerk/expo-router-Wiring direkt fixen.

## Relevant files
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/EAS_BUILD.md`
