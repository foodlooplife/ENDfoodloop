# Tote Buttons entfernen & Design-Politur

## What & Why
Ein durchgängiger Qualitäts-Pass über die komplette FoodLoop-App (health-coach) sowie Admin- und Partner-Dashboards: alle nicht funktionierenden Interaktionselemente (leere `onPress`-Handler, permanente "Bald verfügbar"/Placeholder-Zustände ohne echten Folgezustand, tote Links) werden entweder mit echter Funktionalität verbunden oder sauber entfernt/ausgeblendet. Parallel wird die visuelle Konsistenz (Spacing, Typografie, Zustände: Loading/Empty/Error, Touch-Feedback) gegen die bestehenden Premium-Design-Vorgaben (streng monochrom, Apple-Qualität, ruhiges Design) geprüft und nachgeschärft.

## Done looks like
- Keine sichtbaren Buttons/Icons mehr, die beim Tippen nichts tun (kein leerer `onPress={() => {}}`, kein no-op).
- Jeder verbleibende "Bald verfügbar"/Placeholder-Zustand ist bewusst gestaltet (klar erkennbarer Disabled-Zustand mit Erklärung) statt wie ein kaputter Button auszusehen.
- Konsistente Loading-/Empty-/Error-Zustände auf allen Kernbildschirmen (Today, Pillars, Twin, Discover/Connect, Community, Profile, Shop, Admin-Übersicht, Partner-Dashboard).
- Einheitliche Abstände, Typografie-Skala und Touch-Feedback (Pressable-States) über alle drei Artifacts hinweg, ohne gegen die strikt monochrome Palette (`constants/colors.ts`) zu verstoßen — bestehende sanktionierte Farb-Ausnahmen (Fuel-Accent, Mind-Pastell, Connect-Booking, Twin-Hologramm, Wrapped) bleiben unangetastet.
- App-weiter Typecheck (`pnpm run typecheck`) und die registrierten Validation-Steps bleiben grün.

## Out of scope
- Neue Features oder fachliche Logik, die über "vorhandenen Button/Screen funktionsfähig machen" hinausgeht (das decken die einzelnen Feature-Tasks im Backlog ab).
- Änderungen an der Score-Engine, Datenmodellen oder Backend-Business-Logik.
- Einführung neuer Farben außerhalb der bereits sanktionierten Ausnahmen.

## Steps
1. **Inventur toter Interaktionen** — Systematisch alle drei Artifacts (health-coach, admin-dashboard, partner-dashboards) nach leeren/no-op `onPress`/`onClick`-Handlern, permanenten Placeholder-Texten ohne Funktion und dauerhaft disabled wirkenden, aber sichtbar interaktiv gestylten Elementen durchsuchen. Bekannte Fundstellen als Startpunkt: leere Picker-Handler auf dem Today-Screen, leere Handler in `GutHealth.tsx`, Produkt-Placeholder-Status, Barcode-Scan-Placeholder im Fuel-Track.
2. **Funktion nachrüsten oder Element bereinigen** — Für jede Fundstelle: entweder an bestehende Logik/Navigation anschließen (z. B. Picker öffnet tatsächlich eine Auswahl, Barcode-Button öffnet echten Scan-Flow falls vorhanden, sonst sauber ausblenden) oder das Element entfernen, wenn keine sinnvolle Funktion existiert.
3. **Placeholder-Zustände sauber gestalten** — "Bald verfügbar"/`disabled`-Zustände (Produktdetail, Shop-Parts, Connect-Friend-Requests) erhalten einheitliches visuelles Vokabular (gedimmt, klare Beschriftung, kein Touch-Feedback), damit sie nicht wie Bugs wirken.
4. **Design-Konsistenz-Audit pro Bereich** — Bildschirm für Bildschirm (health-coach Tabs, Pillar-Detailscreens, Admin-Dashboard-Seiten, Partner-Dashboard-Seiten) auf einheitliche Abstände, Typografie, Card-/Shadow-Tokens und Pressable-Feedback prüfen und Ausreißer an bestehende Shared-Components/Tokens angleichen.
5. **Verifikation** — `pnpm run typecheck` sowie alle registrierten Validation-Steps (Pillar-/Score-Engine-Tests, schema-migrations-sync) laufen lassen; Kernbildschirme stichprobenartig per Bundle-Verifikation prüfen (Web-Screenshots von `/twin` & Co. sind wegen des Launch-Gates nicht aussagekräftig, siehe Projekt-Gotchas).

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx:1282,1324`
- `artifacts/health-coach/components/pillar/GutHealth.tsx:71,145`
- `artifacts/health-coach/app/product/[id].tsx:176,466`
- `artifacts/health-coach/components/pillar/FuelFeatures.tsx:503`
- `artifacts/health-coach/components/shop/parts.tsx:293`
- `artifacts/health-coach/app/connect-friends.tsx:378`
- `artifacts/health-coach/constants/colors.ts`
