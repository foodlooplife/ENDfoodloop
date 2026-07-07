# Fix: Tagline-Auswahl bleibt stabil

## What & Why
Im Teilen-Feature (`CreatePostSheet`) wird die Tagline-Auswahl sofort zurückgesetzt, sobald der User einen Chip antippt oder einen eigenen Text tippt. Ursache: der `useEffect`, der `tagline` auf den Default setzt, listet `prefilledCard` als Dependency. Da `prefilledCard` ein Objekt-Prop ist, bekommt es bei jeder Parent-Re-Render eine neue Referenz → Effect feuert erneut → `setTagline(prefilledCard.tagline)` überschreibt die Nutzer-Auswahl sofort.

## Done looks like
- Chip antippen → Chip bleibt markiert, Vorschau aktualisiert sich, kein Zurückspringen
- Eigenen Text tippen → Text bleibt stehen, kein Zurückspringen
- Sheet neu öffnen → Tagline wird korrekt auf den Default zurückgesetzt (gewünschtes Reset-Verhalten bleibt erhalten)

## Out of scope
- Änderungen an der Card-Render-Logik oder anderen Feldern des Sheets

## Steps
1. **Effect-Dependency reparieren** — In `CreatePostSheet.tsx` den `useEffect` (der `setTagline` aufruft) so anpassen, dass er nur bei `visible`-Änderung (Sheet öffnen) feuert, nicht bei jeder neuen `prefilledCard`-Referenz. `prefilledCard` aus dem Dependency-Array entfernen; stattdessen den `prefilledCard`-Wert zum Zeitpunkt des Sheet-Öffnens via `useRef` einfrieren und daraus den initialen Tagline-Wert lesen.

2. **Chip-Selected-Check stabilisieren** — Die `selected`-Berechnung der Chips derzeit gegen `effectiveCard.tagline` prüfen. Stattdessen direkt gegen den `tagline`-State prüfen (`tagline === line`), damit ein Chip korrekt markiert bleibt, sobald er gesetzt wird, ohne vom `effectiveCard`-Fallback beeinflusst zu werden.

## Relevant files
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx:87-105`
