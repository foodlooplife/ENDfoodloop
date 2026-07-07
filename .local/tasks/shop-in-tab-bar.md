# Shop in Tab-Leiste, Profil oben rechts

## What & Why
Der Shop ist aktuell nur über Deep-Links erreichbar (z.B. aus Empfehlungen auf dem Today-Screen). Nutzer finden ihn nicht. Die untere Tab-Leiste soll den Shop direkt zugänglich machen. Das Profil wandert dafür als Icon-Button in die obere rechte Ecke des Home-Screens.

## Done looks like
- Die Tab-Leiste hat 5 Tabs: Home / Loop / Connect / Coach / **Shop** (statt Profil)
- Der Shop-Tab zeigt das bestehende `app/shop.tsx` mit dem passenden Icon (z.B. `shopping-bag`)
- Oben rechts im Home-Screen (Today) erscheint ein kreisrundes Profil-Icon, das zu `/profile` navigiert
- Der bestehende Avatar-Button (bisher → `/checkin`) wird zum Profil-Button; die primäre Check-in-CTA auf dem Today-Screen (der dunkle invertierte Button) bleibt der Haupt-Einstieg für den Check-in
- Alle bestehenden Deep-Links zum Shop (`/shop`) funktionieren weiterhin
- Kein visueller Bruch: Monochrom, Apple-Qualität, korrekte Safe-Area auf iOS

## Out of scope
- Änderungen am Shop-Inhalt oder der Checkout-Logik
- Neue Profil-Seite oder neue Inhalte im Profil

## Steps
1. **Tab-Leiste anpassen** — In `app/(tabs)/_layout.tsx` den `profile`-Tab durch einen `shop`-Tab ersetzen (Label „Shop", Icon `shopping-bag` für Feather / SF Symbol `bag`/`bag.fill`). Den `profile`-Tab auf `href: null` setzen (versteckt, aber Route bleibt erreichbar).
2. **Profil-Icon im Home-Header** — In `app/(tabs)/index.tsx` den bestehenden Avatar-Button (oben rechts, bisher → `/checkin`) so umbauen, dass er zu `/profile` navigiert. Icon: Initials-Avatar wie bisher oder ein `user`-Icon — konsistent mit dem bisherigen Stil. Den Check-in-Einstieg auf dem Today-Screen nicht entfernen (der dunkle CTA-Button bleibt).

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/shop.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
