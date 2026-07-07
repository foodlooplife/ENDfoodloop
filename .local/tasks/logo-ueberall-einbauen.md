# Logo überall sichtbar einbauen

## What & Why
Das FoodLoop-Logo (Teller + Gabel/Löffel + Wortmarke) soll auf allen Hauptscreens der App sichtbar und vollständig dargestellt sein. Das neue PNG-Asset (`FoodLoop_Logo_ohne_Hintergrund_1782722583440.png`) ist transparenter Hintergrund und muss korrekt eingebunden werden. Derzeit fehlt das Logo auf den meisten Tab-Screens (Coach, Pillars, Connect, Profile) und ist auf manchen Screens schlicht nicht sichtbar, weil Tinting fehlt oder das Asset falsch referenziert ist.

## Done looks like
- Das Logo (Teller + Gabel/Löffel Icon) erscheint im Header aller Tab-Screens: Today, Coach, Pillars, Connect, Profile
- Der LaunchSplash und Onboarding zeigen das vollständige Logo (Icon + Wortmarke) — klar sichtbar, schwarz auf weißem Hintergrund
- Sign-in und Sign-up zeigen das vollständige Logo (Icon + Wortmarke) sichtbar
- Das neue PNG-Asset (`attached_assets/FoodLoop_Logo_ohne_Hintergrund_1782722583440.png`) ist in `assets/images/` kopiert und als Quelle in `Logo.tsx` verwendet
- Tinting ist überall korrekt: schwarz (`colors.g1`) auf hellem Hintergrund, weiß auf dunklem (z. B. inverted Check-in CTA)
- Das Partner-Dashboard (partner-dashboards) zeigt das Logo im Header klar sichtbar
- Kein Logo ist abgeschnitten oder unsichtbar (kein falsches `tintColor`, keine fehlenden `resizeMode`-Props)

## Out of scope
- Logo-Animation (außer was bereits in LaunchSequence existiert)
- App-Icon oder Splash-Screen (EAS-Builds)
- Inhaltliche Änderungen an anderen Screens

## Steps
1. **Asset kopieren und Logo.tsx aktualisieren** — Die neue PNG-Datei (`FoodLoop_Logo_ohne_Hintergrund_1782722583440.png`) nach `artifacts/health-coach/assets/images/logo-full.png` und `logo-mark.png` kopieren (oder als separate Datei). `Logo.tsx` so anpassen, dass `LogoFull` das vollständige Logo (Teller + Wortmarke) und `LogoMark` nur das Icon zeigt — jeweils mit `tintColor` aus `useColors()` (schwarz auf hell), `resizeMode="contain"` und angemessener Standardgröße.

2. **Logo in alle Tab-Header einbauen** — In `app/(tabs)/index.tsx` (Today), `coach.tsx`, `pillars.tsx`, `discover.tsx` und `profile.tsx` jeweils das `LogoMark` links im Header-Bereich platzieren, analog zur bestehenden Today-Implementierung. Dabei die bestehenden Header-Layouts nicht zerstören.

3. **LaunchSequence, Sign-in, Sign-up prüfen und korrigieren** — Sicherstellen, dass `LogoFull` in `LaunchSequence.tsx`, `sign-in.tsx` und `sign-up.tsx` klar sichtbar ist: korrektes `tintColor`, ausreichende Größe, weißer/heller Hintergrund als Kontrast.

4. **Onboarding prüfen** — Alle Onboarding-Steps durchgehen und sicherstellen, dass Logo sichtbar und nicht abgeschnitten ist.

5. **Partner-Dashboard** — `artifacts/partner-dashboards/public/logo.svg` durch eine Version ersetzen, die mit dem neuen Logo übereinstimmt (oder die PNG-Datei als `/logo.png` einbinden), und im Dashboard-Header sichtbar darstellen.

## Relevant files
- `artifacts/health-coach/components/Logo.tsx`
- `artifacts/health-coach/assets/images/logo-full.png`
- `artifacts/health-coach/assets/images/logo-mark.png`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/components/LaunchSequence.tsx`
- `artifacts/health-coach/app/(auth)/sign-in.tsx`
- `artifacts/health-coach/app/(auth)/sign-up.tsx`
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/partner-dashboards/public/logo.svg`
- `artifacts/partner-dashboards/src/App.tsx`
- `attached_assets/FoodLoop_Logo_ohne_Hintergrund_1782722583440.png`
