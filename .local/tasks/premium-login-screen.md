# Premium Login & Sign-Up Screen

## What & Why
FoodLoop's first real user touchpoint is the login screen — it must immediately convey that this is a premium AI Health Operating System, not another fitness app. The existing Clerk auth wiring (Task #71, merged) provides the backend; this task builds the cinematic, Apple-quality entry screen on top of it.

## Done looks like
- Opening the app before being signed in shows a dark, full-screen welcome screen (black background, white text) — visually distinct from the app's light-only interior.
- A slow, breathing circular loop animation plays in the background — barely visible, symbolising Fuel × Move × Recover × Mind, never distracting.
- The FoodLoop logo (plate + fork/spoon, tinted white on dark) fades in with a subtle scale animation.
- Hero copy: **"Your body. One intelligent loop."** with subheadline and a muted "Fuel · Move · Recover · Mind" pill row.
- Three authentication states transition smoothly between each other:
  - **Welcome** — Continue with Apple / Continue with Google / Continue with Email + "View Demo Account" secondary link.
  - **Sign-up** — Name / Email / Password fields with validation, "Create FoodLoop account" primary button.
  - **Log in** — Email / Password, "Log in" button, "Forgot password?" link.
- Loading states show contextual copy ("Creating your loop…" / "Signing you in…" / "Loading demo experience…") with a minimal animated loop spinner.
- Success transition: logo briefly "closes" into a loop, background lightens, "Welcome back" flashes, then the app's normal home screen appears — under 1 second total.
- Demo button logs in as `demo@foodloop.life` (credentials from env), sets a demo-mode flag, and shows a non-blocking banner inside the app: "Demo Mode active — all features unlocked with sample data."
- A small trust line at the bottom: "Private by default. Your health data stays yours." with three monochrome micro-icons (privacy · encryption · consent).
- All tap targets ≥ 44 pt; safe-area insets respected; keyboard never covers inputs; Face ID / Apple Sign-In ready; no horizontal scrolling.
- `pnpm run typecheck` stays green.

## Out of scope
- Password reset email flow UI (backend already wired; deep-link handling is a follow-up).
- Biometric / Passkey login (later phase).
- Any changes to the light-mode interior of the app.

## Steps
1. **Route & guard** — Add an `app/login.tsx` screen (or use the existing Clerk auth gate in `app/(tabs)/_layout.tsx`) so unauthenticated users land on the new login screen instead of onboarding. Ensure back-navigation is blocked so users can't bypass login.

2. **Background animation** — Build a single `components/LoginLoopBg.tsx` with a slow-breathing SVG/Animated circular arc (thin hairline, ~8–12 s sine cycle, very low opacity). Must honour `useReducedMotion` (static fallback). No Skia / no Lottie.

3. **Welcome state UI** — Logo (white tint via `LogoFull`), hero headline, subheadline, pillar row, three auth buttons (Apple / Google / Email), trust line, terms micro-copy, "View Demo Account" ghost link. Staggered fade-in via Reanimated (logo 800 ms → headline 600 ms → buttons 120 ms stagger).

4. **Sign-up & Log-in states** — Animated bottom-sheet-style panel that slides up over the background. Dark translucent card (`rgba(255,255,255,0.06)`), rounded inputs with focus glow, password visibility toggle, inline validation errors ("Bitte eine gültige E-Mail eingeben." etc.), primary button with press scale 0.98.

5. **Auth wiring** — Connect each button to the existing Clerk hooks (`useSignIn`, `useSignUp`, `useOAuth`). Apple Sign-In and Google OAuth already configured in Clerk; wire them here. Loading spinner replaces button text during async calls. Map Clerk errors to user-friendly German copy.

6. **Demo account flow** — `signInDemo()` calls `signInWithEmail(EXPO_PUBLIC_DEMO_EMAIL, EXPO_PUBLIC_DEMO_PASSWORD)`. After sign-in, set `isDemoMode = true` in `FoodLoopContext`. Show a slim banner at the top of the Today screen: "Demo-Modus aktiv — alle Features mit Beispieldaten freigeschaltet." Demo credentials are in `.env` as `EXPO_PUBLIC_DEMO_EMAIL` / `EXPO_PUBLIC_DEMO_PASSWORD` (non-secret demo, already pattern-used elsewhere).

7. **Success transition** — After successful auth, run a 600 ms sequence: logo scale-out + opacity fade → background `backgroundColor` animated to `#FFFFFF` → hand off to the router. Use Reanimated `withSequence`; reduced-motion skips animation.

8. **Accessibility & polish** — `accessibilityLabel` on every button, `accessibilityRole="text"` on headlines, `returnKeyType` chaining on form fields, `KeyboardAvoidingView` with platform offset, minimum font size 14, no legal text under 12.

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/components/Logo.tsx`
- `artifacts/health-coach/app/_layout.tsx`
