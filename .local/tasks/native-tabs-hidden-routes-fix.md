# Coach & Alle Säulen Buttons tot (Liquid-Glass-Geräte)

## What & Why
Auf Geräten mit iOS Liquid Glass rendert die App `NativeTabLayout` (in `app/(tabs)/_layout.tsx`) statt `ClassicTabLayout`. `NativeTabLayout` registriert nur `index`, `loop`, `twin`, `discover`, `shop`, `profile` als `NativeTabs.Trigger`. Die Screens `coach` und `pillars` sind dort — anders als im `ClassicTabLayout`, wo sie mit `href: null` als navigierbare, aber unsichtbare Tabs eingebunden sind — überhaupt nicht registriert. Dadurch laufen alle Buttons ins Leere, die per `router.push("/(tabs)/coach" ...)` oder `router.push("/(tabs)/pillars" ...)` navigieren: der Coach-Button im Home-Header, „Coach fragen" und „Alle Säulen" in `CoreNavBar`, sowie die „Coach"-Kachel im Quick-Loop-Grid auf dem Home Screen (und weitere Stellen, die denselben Pfad nutzen, z. B. `loop.tsx`).

## Done looks like
- Auf Liquid-Glass-Geräten (`NativeTabLayout` aktiv) führen „Coach fragen", „Alle Säulen" und die Quick-Loop-Kachel „Coach" tatsächlich zum Coach-Chat bzw. zur Säulen-Übersicht — genau wie im Classic-Tab-Modus.
- Alle bestehenden Navigationsaufrufe zu `/(tabs)/coach` und `/(tabs)/pillars` funktionieren unverändert in beiden Tab-Modi (Native & Classic), ohne dass Aufrufer-Code angepasst werden muss.
- Der Tab-Bar-Look bleibt unverändert (`coach`/`pillars` weiterhin nicht als sichtbare Tabs im Bottom-Bar).

## Out of scope
- Keine Änderungen an Score-Engine, Coach-Logik oder Pillar-Screens selbst.
- Kein Redesign der Tab-Bar oder der `CoreNavBar`/Quick-Loop-UI.

## Steps
1. **Ursache verifizieren** — Auf einem Gerät/Simulator mit `isLiquidGlassAvailable() === true` bestätigen, dass `coach`/`pillars` über `NativeTabs` tatsächlich nicht erreichbar sind (bzw. das Fehlverhalten reproduzieren), damit die Änderung gezielt greift.
2. **Coach & Pillars unter Native Tabs erreichbar machen** — `NativeTabLayout` so erweitern, dass `coach` und `pillars` navigierbar sind, ohne in der Bottom-Bar sichtbar zu werden. Prüfen, welcher Ansatz mit der installierten `expo-router/unstable-native-tabs`-Version funktioniert (z. B. ein verstecktes `NativeTabs.Trigger` falls unterstützt, oder Umzug dieser beiden Screens aus der `(tabs)`-Gruppe in eine Stack-Route außerhalb des Tab-Navigators, mit Anpassung aller Navigationsaufrufe auf den neuen Pfad).
3. **Alle Aufrufstellen konsistent halten** — Sicherstellen, dass Home (`index.tsx`), `CoreNavBar`, `loop.tsx` und alle sonstigen Stellen, die zu `/(tabs)/coach` oder `/(tabs)/pillars` navigieren, nach der Änderung weiterhin korrekt funktionieren (Pfade ggf. zentral anpassen, falls sich die Route ändert).
4. **Verifikation in beiden Tab-Modi** — Workflow neu starten (für aktualisierte expo-router-Routentypen), Typecheck laufen lassen, und Navigation sowohl im Classic- als auch im Native-Tab-Modus funktional bestätigen (z. B. über Bundle-Verifikation, da Web-Screenshots von Tab-Wechseln unzuverlässig sind).

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx:93-106,975-1009,1123-1166,1185-1219`
- `artifacts/health-coach/components/CoreNavBar.tsx`
- `artifacts/health-coach/app/(tabs)/loop.tsx:124-141`
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
- `artifacts/health-coach/components/QuickAddFAB.tsx`
