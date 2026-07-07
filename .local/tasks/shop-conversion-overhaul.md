# Shop: Conversion-Overhaul im Apple/Whoop-Stil

## What & Why
Der Shop ist aktuell eine reine Produktliste. Ziel ist ein hochwertig integrierter Einkaufsbereich im Stil von Apple Health / Whoop: Produkte werden persönlich begründet ("Warum genau du, genau jetzt"), mit klinischen Timing-Hinweisen erklärt, und nach einem Kauf automatisch als Einnahme-Erinnerung in den Tagesablauf eingebettet — so entsteht eine echte Feedback-Schleife zwischen Score → Kauf → Protokoll → Score.

## Done looks like
- Jede Produktkarte zeigt eine **persönliche Begründung** ("Dein Magnesium-Level liegt 18 % unter Baseline — Recover leidet"), das genaue **Wann & Wie viel** ("20:00 Uhr, 400 mg mit Wasser") und das **Evidenz-Level** als Pill-Badge.
- Ein neues **Produkt-Detail-Sheet** (Halbmodal) öffnet beim Tap auf eine Karte: Hero-Bild, Score-Impact-Visualisierung (vorher/nachher Balken), Wirkmechanismus als nummerierte Schritte, FAQ-Akkordeon und ein großer CTA-Button "In den Plan aufnehmen".
- Nach einem Kauf (oder "Demo: aktivieren") landet das Supplement als echte `scheduleRow` im Tagesablauf auf der Today-Seite (Icon, Zeit, Dosierung, deep-link zurück zum Produkt). `dailyPlan.ts` / `buildDailyOperatingPlan` berücksichtigt gekaufte Supplemente via `supplementIntelligence` + `purchaseEvents`.
- Der Shop-Einstieg aus dem Today-Screen wird als **editorial Spotlight-Banner** gestaltet (Score-spezifische Headline + 2-3 Pin-Produkte), kein generischer "Shop"-Link mehr.
- **Bundle-Karten** bekommen eine "Deine Lücken werden abgedeckt"-Visualisierung mit Mini-Pillar-Balken.
- Animierter **Kauf-Konfetti-Moment** (monochrome, Reanimated) und Toast "Supplement wurde in deinen Tagesplan aufgenommen".
- Streng monochrom; kein neuer Farbwert, keine Hue.

## Out of scope
- Echter Payment-Flow / Stripe-Checkout (bestehende Demo-Purchase-Events bleiben)
- Produktbilder-Upload oder CDN
- Push-Notifications für Einnahme-Erinnerungen

## Steps

1. **`ProductDetailSheet` Komponente** — Halbmodal (BottomSheet-Stil via `Animated` + `expo-blur`): Hero (Produktname + Kategorie-Icon + Evidenz-Badge), persönliche Score-Impact-Bar (deterministisch aus `supplementIntelligence` + aktueller Pillar-Score), Wirkmechanismus als nummerierte Liste (bestehende `reason`-Texte ausbauen), Timing + Dosierung prominent, FAQ-Akkordeon (3 Fragen aus dem bestehenden Produkt-Datensatz ableiten), CTA "In den Plan aufnehmen" → triggert `addPurchaseEvent` + Schedule-Integration.

2. **Produkt-Daten um Timing & Dosierung erweitern** — Bestehende `Product`-Typen in `lib/types.ts` um `dosageMg?: number`, `dosageLabel: string` ("400 mg"), `takingTime: string` ("20:00 Uhr"), `mechanism: string[]` (1–3 Sätze Wirkmechanismus) ergänzen. Demo-Produkte in `lib/demoData.ts` mit realen Werten befüllen (Magnesium, Omega-3, Vitamin D etc.).

3. **Schedule-Integration nach Kauf** — `buildDailyOperatingPlan` in `lib/dailyPlan.ts`: nach `purchaseEvents` gefilterte Supplemente werden als eigene `scheduleRow`s mit `icon`, `time`, `label` (Produktname + Dosierung) und `route` ("/shop?product=…") eingefügt. Nur Produkte mit `category === "supplement"` und Kauf-Datum ≤ today. `OperatingPlan.tsx` rendert diese Zeilen mit einem Kapsel-Icon.

4. **Kauf-Konfetti + Toast** — Nach `addPurchaseEvent` in `shop.tsx`: monochromet Reanimated-Konfetti (kleine schwarze Rechtecke fallen von oben, kurze Fade-Dauer) + `showToast("Supplement in deinen Plan aufgenommen")`.

5. **Produktkarten-Redesign** — `shop.tsx`-Karten im Apple-Stil: volle Breite, scharfer Titel-Subtext ("Warum für dich"), Zeit-Pill + Evidenz-Pill inline, Score-Delta als kleiner Balken-Preview, Sekundär-Button "Kostenlose Alternative" bleibt. Karte tappt in `ProductDetailSheet`.

6. **Spotlight-Banner auf Today** — `components/OperatingPlan.tsx` oder direkt in `app/(tabs)/index.tsx`: wenn `topRecommendation.type === "shop"`, statt eines Link-Rows ein volles editorial Banner (Headline aus Pillar-Kontext, 2 Pin-Produkte mit Icon + Titel + Evidenz-Pill, CTA → `/shop`).

7. **Bundle-Karten-Visualisierung** — Bundle-Karten in `shop.tsx` um eine Mini-Pillar-Bar-Reihe ergänzen (Recover/Move/Fuel/Mind) die zeigt, welche Lücken das Bundle abdeckt — deterministisch aus den `pillar`-Tags der enthaltenen Produkte berechnet.

## Relevant files
- `artifacts/health-coach/app/shop.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/constants/colors.ts`
