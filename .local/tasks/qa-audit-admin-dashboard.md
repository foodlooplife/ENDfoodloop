# QA-Audit Admin-Dashboard

## What & Why
Das FoodLoop Admin-Dashboard soll komplett durchgeklickt werden, um tote Buttons, kaputte Links und falsche Umleitungen nach den zuletzt gemergten Änderungen zu finden und zu beheben.

## Done looks like
- Jeder Sidebar-/Mobile-Nav-Eintrag (`Übersicht`, `Nutzer`, `Bewerbungen`, `Moderation`, `Connect`, `Datenschutz`, `Feature-Flags`, `Rewards`, `Coach`, `Shop`, `Bestellungen`, `Betriebskosten`, `Artikel`, `Lauf-Analytics`, `Core-Engine KPIs`, `Datenbank`, `Content-Links`) lädt seine Seite fehlerfrei.
- Alle Buttons/Aktionen innerhalb jeder Seite (Detailansichten, Filter, Freigeben/Ablehnen-Aktionen, Modals, Formulare) wurden ausgelöst und führen zu korrektem Verhalten statt No-ops oder Fehlern.
- Der `Abmelden`-Button (Sidebar-Footer und Mobile-Header) funktioniert korrekt.
- Dynamische Status-Badges (Bewerbungen, Moderation, Datenschutz) verlinken korrekt zur gefilterten Ansicht.
- Gefundene tote Buttons/falsche Umleitungen sind bei kleinem Scope direkt gefixt, sonst klar dokumentiert.
- Ein kurzer Ergebnisbericht liegt am Ende vor.

## Out of scope
- Neue Admin-Features.
- Backend-Änderungen jenseits dessen, was zur Behebung eines toten Buttons nötig ist.

## Steps
1. **Hauptnavigation prüfen** — Jeden Sidebar-/Mobile-Nav-Eintrag öffnen und verifizieren, dass die Seite lädt und zur URL passt.
2. **Seiten-interne Aktionen prüfen** — Auf jeder Seite alle Buttons, Tabellen-Aktionen, Filter, Modals und Formulare durchklicken/testen.
3. **Auth & Badges prüfen** — Abmelden-Flow sowie die dynamischen Benachrichtigungs-Badges auf korrekte Verlinkung prüfen.
4. **Fixes & Report** — Eindeutige, kleine Bugs direkt fixen; größere Probleme dokumentieren. Abschließend kurzen Bericht liefern.

## Relevant files
- `artifacts/admin-dashboard/src/App.tsx`
- `artifacts/admin-dashboard/src/components/layout.tsx`
