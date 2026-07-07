# Profil sichtbar & aufgeräumt

## What & Why
Das Profil-Tab existiert als Screen, ist aber nicht in der Tab-Leiste registriert. Nutzer können es nur über einen versteckten Chip in den Home-Quick-Actions finden. Zusätzlich ist der Screen 1.500+ Zeilen lang mit einem unstrukturierten "Demo & Mehr"-Dump von 20+ Einträgen, und enthält Farbverstöße gegen die streng-monochromen App-Regeln.

## Done looks like
- Im Home-Screen gibt es oben rechts einen dauerhaften Avatar-Button (Profilbild oder Initialen-Platzhalter), der direkt zum Profil navigiert — sichtbar von jedem State aus.
- `profile` ist in `_layout.tsx` als regulärer Tab registriert (Personen-Icon, Label "Profil"), sodass er auch per Tab-Bar erreichbar ist.
- Der "Demo & Mehr"-Dump ist in klar benannte Unter-Sektionen aufgeteilt (z. B. „Gesundheit & Features", „Account & Abo", „Daten & Datenschutz") — keine lange ungroupte Liste mehr.
- Alle Farbwerte in profile.tsx (`c.green`, `c.blue`, `c.orange`, `c.red` bei ControlRow-Icons und Toggles) sind auf monochromes `c.ink` / `c.tertiary` umgestellt.
- Alle ControlRow-Einträge navigieren korrekt zu ihren Zielen (keine silently-broken Links).

## Out of scope
- Neue Profilfelder oder neue Settings-Screens
- Änderungen am Inhalt der verlinkten Sub-Screens (membership, notifications etc.)
- Dark Mode

## Steps
1. **Tab registrieren** — `profile` in `_layout.tsx` als `Tabs.Screen` eintragen (NativeTabs + Feather-Fallback, SF-Symbol `person.crop.circle`, Label „Profil"). Da 6 Tabs ungewöhnlich sind: als letzten Tab einfügen, Shop bleibt.

2. **Avatar-Button im Home-Header** — Oben rechts im Home-Screen (`index.tsx`) einen kleinen Kreis-Button mit dem Profilbild (oder Initialen-Fallback) einbauen, der `router.push("/profile")` auslöst. Kein neues State — `profile.photoUri` und `profile.displayName` sind bereits im Context.

3. **Profile-Screen-Sektionen** — Den "Demo & Mehr"-Block in logische Gruppen aufteilen: (a) Gesundheit (Recovery, Rehab, Prävention, Travel), (b) Features (Autopilot, Wrapped, Community, Rewards, Wallet), (c) Account & Abo (Mitgliedschaft, Corporate, Investor), (d) Einstellungen (Benachrichtigungen, Siri, Demo-Einstellungen). Jede Gruppe bekommt einen eigenen `SectionLabel`.

4. **Monochrome-Fix** — `c.green`/`c.blue`/`c.orange`/`c.red` in ControlRow-`color`-Props und Toggle-`trackColor` auf `c.ink` bzw. `c.tertiary` umstellen. Einzige erlaubte Ausnahme: destructive-rote Farbe für „Alle Daten löschen" (behalten, da Sicherheitshinweis).

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
