# Share-Icon oben rechts bei Mind/Move/Recover

## What & Why
Bei Fuel ist der Share-Button ein kleines Icon oben rechts in der eigenen Navigationsleiste. Bei Mind, Move und Recover ist er dagegen ein breiter Text+Icon-Button unterhalb der Hero-Karte. Das soll vereinheitlicht werden: Share-Icon soll auch bei diesen drei Säulen oben rechts erscheinen.

## Done looks like
- Auf den Pillar-Screens Mind, Move und Recover erscheint oben rechts im Header ein `share-2`-Icon-Button.
- Der bisherige breite „[Pillar] teilen"-Button unterhalb des Hero-Cards entfällt.
- Tap auf das Icon öffnet weiterhin das `CreatePostSheet`.
- Das Verhalten (SharePayload, Toast, Sheet) bleibt identisch.

## Out of scope
- Fuel-Screen – hat bereits eine eigene Navigationsleiste mit Share-Icon, bleibt unverändert.
- Änderungen am CreatePostSheet oder der Share-Logik.

## Steps
1. **`headerRight` in `Stack.Screen` einhängen** — In `app/pillar/[key].tsx` die `Stack.Screen`-Options um `headerRight` ergänzen: ein `Pressable` mit `Feather name="share-2"`, das `setShareOpen(true)` aufruft. Styles analog zum Fuel-`shareBtn` (kleines Icon, keine Beschriftung).
2. **Breiten Share-Button entfernen** — Den `{/* ── Share button ── */}`-Block (aktuell zwischen Hero-Card und Alle-Details-Toggle) vollständig entfernen. Die `styles.shareBtn`-Definition in den Styles ebenfalls bereinigen, falls sie danach unbenutzt ist.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx:264-278`
