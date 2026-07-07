# Premium Welcome & Auth Screens

## What & Why
Die bestehenden Auth-Screens (`(auth)/sign-in.tsx`, `(auth)/sign-up.tsx`) sind funktional korrekt (Clerk-Hooks, SSO-Buttons, E-Mail-Verifizierung), aber visuell schlicht — heller Hintergrund, einfaches Formular. Dieser Task ersetzt das visuelle Layer durch einen cineastischen, dunklen Premium-Eingangsbildschirm im Stil von Apple, Linear und Oura: der erste echte Eindruck von FoodLoop.

Die gesamte Clerk-Auth-Logik (useSignIn, useSignUp, SSOButtons, Verifikationscodes) bleibt unberührt — nur das visuelle und UX-Layer wird ersetzt.

## Done looks like
- Ein **Welcome-State** (neuer Bildschirm oder erster Zustand in sign-in) zeigt: Logo (fade-in, leichte Tiefe), Hero-Headline "Your body. One intelligent loop.", Subheadline, "Fuel · Move · Recover · Mind"-Pillar-Zeile, drei Buttons (Continue with Apple / Continue with Google / Continue with Email), Trust-Zeile ("Private by default. Your health data stays yours."), AGB-Text, Demo-Button
- Klick auf "Continue with Email" öffnet das E-Mail/Passwort-Formular (Sign-in- oder Sign-up-State) — entweder als Bottom-Sheet oder als weicher Übergang innerhalb desselben Screens
- Eine **dezente Hintergrundanimation** läuft auf allen Auth-Screens: ein langsam pulsierender, kreisförmiger Loop (thin ring, breathing scale/opacity, 8–12 s Zyklus) via Reanimated — kein Skia, kein Three.js
- **Dunkles Design** ausschließlich für die Auth-Screens: Background `#000`, Primary Text `#FFF`, Secondary `#A1A1A6`, Cards `rgba(255,255,255,0.06)`, Borders `rgba(255,255,255,0.12)`, Primary Button `#FFF` mit schwarzem Text — die restliche App bleibt hell
- **Staggered fade-in** aller Elemente (Logo 800 ms, Headline 600 ms, Buttons 120 ms versetzt) via Reanimated
- **Premium Input-Felder**: große abgerundete Felder, dunkler transluzenter Hintergrund, dünner Rahmen, sichtbarer Focus-State (Helligkeit), Passwort-Sichtbarkeits-Toggle, Fehlermeldungen auf Deutsch
- **Loading-States**: "Anmeldung läuft…" / "Konto wird erstellt…" / "Demo wird geladen…" mit einem cleanen animierten Mini-Loop statt eines Standard-Spinners
- **Demo-Button** ("Demo-Zugang starten") — klein, dezent, secondary — meldet sich mit den Env-Vars `DEMO_EMAIL`/`DEMO_PASSWORD` an; zeigt danach einen Hinweis-Banner "Demo aktiv — alle Features freigeschaltet"
- **Success-Transition**: kurzes Aufhellen des Backgrounds + "Willkommen" vor dem Wechsel zum Home-Screen (max. 700 ms)
- `(auth)/_layout.tsx` und die SSOButtons-Komponente bleiben strukturell unverändert; nur das visuelle Styling wird überschrieben
- Kein horizontales Scrollen, sichere Safe-Area, Keyboard-avoidance, alle Tap-Targets ≥ 44 pt

## Out of scope
- Änderungen an der Clerk-Logik, Auth-Flows, API-Routen oder dem Onboarding-Gate
- Dark Mode für den Rest der App (nur Auth-Screens sind dunkel)
- Neue Auth-Provider oder Passwort-Reset-Flow (bleibt als Clerk-Standard-Flow)
- Apple Sign-In / Google Sign-In tiefes Debugging (das ist Task #118)
- Web/PWA-Optimierungen (App ist native Expo iOS)

## Steps

1. **Auth-Theme-Token erstellen** — Lege in `constants/colors.ts` oder einer neuen `constants/authColors.ts` die dark-only Tokens für Auth-Screens fest (background, ink, secondary, border, card, etc.) als separate Konstante, die nur in der `(auth)`-Gruppe importiert wird. Der Rest der App bleibt unberührt.

2. **Animierter Hintergrund** — Erstelle `components/auth/AuthBackground.tsx`: ein `Animated.View` mit einem SVG-Circle (react-native-svg) oder einem einfachen `View` mit `borderRadius` + Reanimated `withRepeat`/`withTiming` für den pulsierenden Loop-Ring (scale 0.96 → 1.04, opacity 0.04 → 0.12, 10 s Zyklus). Reduced-Motion-Check via `useReducedMotion` → statischer Ring.

3. **Welcome-Screen** — Baue `app/(auth)/welcome.tsx` (neuer Screen) oder erweitere `sign-in.tsx` um einen Welcome-State (bevorzugt: eigener Screen, damit die Expo-Router-Navigation sauber bleibt). Enthält: Logo (mit fade-in-Animation), Hero-Headline, Subheadline, Pillar-Zeile, drei Social/Email-Buttons, Trust-Zeile, AGB-Text, Demo-Button. "Continue with Apple/Google" delegiert direkt an `SSOButtons`. "Continue with Email" navigiert zu `/(auth)/sign-in` (oder wechselt den State). Setze `welcome` als default-Route in `(auth)/_layout.tsx` wenn kein Sign-in.

4. **Sign-in Screen redesignen** — Ersetze das visuelle Layer von `sign-in.tsx` mit dem dunklen Theme, AuthBackground, premium Input-Feldern (inklusive Password-Toggle), staggered fade-in via Reanimated `FadeInDown`, Loading-State-Text + Mini-Loop, Success-Transition (Background-Aufhellung + "Willkommen"). Die gesamte Clerk-Logik (`useSignIn`, MFA-Verifizierungs-State) bleibt exakt gleich.

5. **Sign-up Screen redesignen** — Wie Step 4 für `sign-up.tsx`: dunkles Theme, premium Felder, staggered Animation, Loading / Verifizierungs-State mit Code-Input, Success-Transition. Clerk-Logik (`useSignUp`, `verifications.sendEmailCode`) bleibt exakt gleich.

6. **Demo-Button** — Im Welcome-Screen (und sekundär im Sign-in): kleiner "Demo-Zugang starten"-Button; ruft `signIn.password({ emailAddress: EXPO_PUBLIC_DEMO_EMAIL, password: ... })` auf (Demo-Credentials als `EXPO_PUBLIC_DEMO_EMAIL` aus Env-Var, Passwort entweder ebenfalls als Env-Var oder als fest verdrahteter Demo-Wert, nie als Default-Plaintext im Prod-Bundle). Nach erfolgreichem Login: Banner "Demo aktiv" in FoodLoopContext setzen (neues `isDemoMode`-Flag, no-op wenn Env-Var fehlt).

7. **Animierte Micro-Interaktionen** — Button-Press: `scale(0.98)` via Reanimated `useAnimatedStyle` + `withSpring`; Input-Focus: Border-Helligkeit via Animated-State; Stagger für Buttons: sequenzielles `FadeIn` mit 120 ms Delay-Inkrement.

## Relevant files
- `artifacts/health-coach/app/(auth)/sign-in.tsx`
- `artifacts/health-coach/app/(auth)/sign-up.tsx`
- `artifacts/health-coach/app/(auth)/_layout.tsx`
- `artifacts/health-coach/components/auth/SSOButtons.tsx`
- `artifacts/health-coach/components/Logo.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
