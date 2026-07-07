# Loopy Intelligence "Plan anpassen" Button reparieren

## What & Why
Im Digitalen Zwilling (`/twin`) zeigt die „Loopy Intelligence"-Karte erkannte Verhaltensmuster und fragt „Soll ich deinen Plan anpassen?". Der zugehörige Button „Plan anpassen" navigiert aktuell nur mit `router.push("/(tabs)/coach")` ohne Parameter zum Coach-Tab — der Chat öffnet sich leer, es passiert nichts Sichtbares. Für den Nutzer wirkt der Button „tot". Der Coach-Screen unterstützt bereits ein etabliertes Deep-Link-Muster (`intent=ask` + `q=...`), das automatisch eine Frage vorausfüllt und absendet (wird u. a. für Suggested Questions und Produkt-/Partner-/Protokoll-Erklärungen genutzt). Der Button muss dieses Muster nutzen, statt blind zu navigieren.

## Done looks like
- Tippen auf „Plan anpassen" auf der Twin-Karte öffnet den Coach-Tab und stellt sofort sichtbar eine konkrete, auf das erkannte Muster bezogene Anpassungs-Anfrage (z. B. „Pass meinen Plan an: <Musterbeschreibung>"), die automatisch abgeschickt wird und eine Coach-Antwort auslöst — kein leerer Chat mehr.
- Ist aktuell kein Muster erkannt (`patterns.length === 0`), fragt der Button sinnvoll allgemein nach einer Plananpassung, statt auf ein nicht-existentes Muster zu verweisen.
- Verhalten ist konsistent mit dem bestehenden „Warum?"-Button direkt daneben, der bereits korrekt über `onAsk` funktioniert.

## Out of scope
- Änderungen an der Mustererkennung selbst (`twinPatterns`/`twinAccuracy`).
- Neue Coach-Intents oder -Antwortlogik über das bestehende `adjust`-Chip-Verhalten hinaus.

## Steps
1. **Button-Wiring korrigieren** — Den „Plan anpassen"-Button auf der Twin-Karte so umbauen, dass er denselben `intent=ask` + `q`-Deep-Link an `/(tabs)/coach` sendet wie andere funktionierende Einstiegspunkte, mit einer musterbezogenen Frage (analog zum bestehenden `onAsk`-Aufruf für „Warum?" direkt daneben) statt eines parameterlosen `router.push`.
2. **Fallback ohne Muster prüfen** — Sicherstellen, dass bei `patterns.length === 0` eine sinnvolle generische Anfrage gesendet wird statt eines Verweises auf ein nicht vorhandenes Muster.
3. **Manuell verifizieren** — Per Typecheck und Bundle-Verifikation (kein Screenshot, siehe Gotchas) sicherstellen, dass der Coach-Screen die Frage beim Deep-Link tatsächlich vorausfüllt und absendet.

## Relevant files
- `artifacts/health-coach/app/(tabs)/twin.tsx:1792-1830`
- `artifacts/health-coach/app/(tabs)/coach.tsx:306-360`
- `artifacts/health-coach/lib/coach.ts:52`
