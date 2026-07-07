# Shop als Score-to-Cart Engine

## What & Why
Der bestehende Shop (`app/shop.tsx`) ist heute eine einfache, nach schwächster Säule sortierte Produktliste. Er soll zu einem vollständigen **Score-to-Cart Health-Commerce-Layer** ausgebaut werden, der nicht wie ein generischer Supplement-Shop wirkt, sondern jede Empfehlung aus Score/Pillar-Daten ableitet, erklärt, immer eine kostenlose Alternative zeigt und einen **echten Feedback-Loop** schließt: Kauf → Nutzung → Feedback fließen (nur bei tatsächlicher Nutzung, nicht beim bloßen Kauf) zurück in den Biological Score.

Leitlogik: **Biological Score → Pillar-Trigger → AI-Coach-Erklärung → kuratierte Empfehlung → Kauf/Ablehnung → Feedback → Score-Impact → bessere Empfehlung.**

Alles bleibt konsistent mit der App-Architektur: deterministisch, lokal-first (AsyncStorage, kein echtes Backend), streng monochrom (nur Graustufen-Tokens), Apple-Quality, deutsche UI.

## Done looks like
- Shop-Home zeigt oben max. **3 Hauptempfehlungen** „Aus deinem Score empfohlen", jede mit Grund, auslösendem Pillar/Metrik, kostenloser Alternative, optional-Label, „In den Warenkorb" und „Ausblenden"; darunter Kategorien (Fuel/Move/Recover/Mind/Programs/Hardware).
- Auf dem Today-Screen erscheint **max. 1** Haupt-Shop-Empfehlung (in der bestehenden „Empfohlene Aktionen"-Logik).
- Jede Empfehlung beantwortet sichtbar: warum, welcher Score/Pillar, notwendig oder optional, kostenlose Alternative, was beobachtet werden soll, Datenschutz/Partner-Transparenz, Ausblenden möglich.
- Produktdetail zeigt Marke/Partner, Preis, Pillar-Tags, Begründung + auslösende Daten, kostenlose Alternative, Beobachtungshinweis, Evidence-Tier, Safety-Notes, Partner-Transparenz, „In den Warenkorb", „Nicht relevant", „Ähnliche Empfehlungen ausblenden".
- Warenkorb als Bottom-Sheet mit Wallet-Credit-Anrechnung, Demo-Checkout, Datenschutz-Hinweis (keine Gesundheitsdaten an Partner ohne separates Opt-in), Bestätigung.
- Nach Kauf: „Als Routine hinzufügen?", Nutzungszeitpunkt, Hinweis „Kauf allein verbessert den Score nicht — Nutzung und Ergebnis zählen"; später Feedback-Abfrage (genutzt/vertragen/hilfreich/Score-Veränderung/wieder empfehlen/Notiz).
- Käufe erzeugen ein PurchaseEvent (nur schwacher *expected* Impact), Nutzung ein ProductUsageEvent (*observed*), positives Feedback über Zeit *confirmed* Impact; negatives Feedback bzw. mehrfaches Ausblenden senken künftige Empfehlungen (*negative*/*dismissed*).
- Der Biological Score berücksichtigt diese Impact-Events als **kleinen, gedeckelten, konfidenzgewichteten, transparenten** Beitrag — Determinismus bleibt erhalten, ein Kauf allein bewegt den Score nicht spürbar.
- No-Spam-Regeln greifen: keine Wiederholung nach 3× Ausblenden, keine Empfehlung bei niedriger Datenqualität/Konfidenz, bei Mind/Recovery besonders zurückhaltend (Recovery zeigt zuerst die kostenlose Routine).
- Mindestens ~60 deterministische Demo-Produkte über alle Kategorien; Shop ist mit Fuel, Move, Recover, Mind, Connect und Wallet verbunden.
- Eine dezente Feedback-Loop-Visualisierung zeigt: Score-Trigger → Empfehlung → Nutzung → Feedback → Score-Impact (zurück in den Health Graph).

## Out of scope
- Echtes Backend / echte Bezahlung / echte Affiliate- oder Partner-APIs: nur Demo-Checkout, lokale Services und vorbereitete Felder (`affiliateUrl`, Provider-Abstraktion). Keine neuen Routen im api-server.
- Echte Foto-/Produkt-KI oder externer Produkt-Sync (CSV/API nur als vorbereitete Abstraktion/Felder).
- Testing/Hardware-Produkte (Bluttest, CGM, Wearable, EKG) nur als „später"-Platzhalter, nicht funktional.
- Medizinische Aussagen/Diagnosen, Angst- oder Druck-Kommunikation, Dark Patterns, Countdown-/Rabattbanner — explizit verboten.
- Änderungen am Connect-/Community-Layer selbst (wird in der laufenden Connect-Aufgabe gemacht); hier nur lesende Anbindung an gebuchte/absolvierte Sessions.

## Steps
1. **Datenmodell & Seed-Produkte** — Reichere das `Product`-Modell um die nötigen Felder an (Kategorie, `pillarTags`, `triggerTags`, `evidenceTier` 1–4, `medicalClaimFree`, `requiresConsent`, kostenlose Alternativen, `usageInstructions`, `safetyNotes`, `priceCents`, `partner`/`brand`, `affiliateUrl`, `active`) und definiere mindestens ~60 deterministische Demo-Produkte über Fuel/Move/Recover/Mind plus Programs/Hardware (Testing/Hardware als „später"-Platzhalter). Lege die Event-/Recommendation-Typen an (ProductRecommendation, PurchaseEvent, ProductUsageEvent, ScoreImpactEvent, ProductProvider).

2. **Shop-Recommendation-Engine** — Baue eine deterministische Engine, die aus aktuellem Score, schwächstem/limitierendem Pillar, Drivern, Nutzerziel, Consent und bisherigem Feedback die Priorität bildet (pillarImpact × confidence × userGoalFit × actionability × evidenceTier × affordability × nonSpamFactor × feedbackFit). Erzeugt pro Produkt eine erklärbare Empfehlung mit Trigger-Metrik, Begründung, Stärke, Konfidenz, optional-Flag und kostenloser Alternative. Erzwingt die No-Spam-Regeln (max 1 auf Today, max 3 auf Shop-Home, keine Empfehlung bei niedriger Konfidenz, kein Re-Pitch nach 3× Dismiss, Mind/Recovery zurückhaltend, Recovery zeigt zuerst kostenlose Routine).

3. **Score-Impact-Feedback-Loop** — Implementiere die ScoreImpactEvent-Logik mit den Impact-Typen expected/observed/confirmed/negative/dismissed und der Regel, dass ein Kauf nur schwachen *expected* Impact erzeugt, *observed*/*confirmed* erst durch tatsächliche Nutzung + plausibles Feedback/Messsignal entstehen. Integriere die Events als kleinen, **gedeckelten und konfidenzgewichteten** Beitrag in die Score-Berechnung, ohne den dokumentierten deterministischen Score-Pfad oder bestehende Pillar-/Score-Tests zu brechen; negatives/dismissed-Feedback senkt künftige Empfehlungen. Quelle der Events sind neben Käufen/Nutzung auch (lesend) gebuchte/absolvierte Connect-Sessions und abgeschlossene Workouts/Protokolle.

4. **State, Services & Persistenz** — Erweitere `FoodLoopContext` um Warenkorb, Käufe, Nutzungs- und Feedback-Events, Impact-History und Dismiss-Zähler mit AsyncStorage-Persistenz (gleiches Muster wie checkin/loggedMeals, inkl. Datums-Rollover wo sinnvoll). Lege eine lokale Service-Schicht an (productProvider, recommendation, cart, walletCheckout, productFeedback, scoreImpact), die das prompt-seitige API-Routenschema spiegelt, aber lokal arbeitet und später gegen den api-server tauschbar bleibt.

5. **Wallet-Integration & Demo-Checkout** — Verbinde Warenkorb/Checkout mit dem bestehenden Wallet-Ledger: Wallet-Credit reduziert den Preis, jede Buchung landet als Ledger-Eintrag (hold/debit), Demo-Checkout erzeugt ein PurchaseEvent. Datenschutz: keine Weitergabe von Gesundheitsdaten an Partner ohne separates Opt-in; Arbeitgeber/Corporate sehen keine individuellen gesundheitsbezogenen Käufe.

6. **Shop-UI-Screens** — Baue/überarbeite die Screens streng monochrom und Apple-Quality: Shop-Home (Top-3 + Kategorien), Produktdetail, Warenkorb als Bottom-Sheet, After-Purchase-Flow (Routine/Zeitpunkt/Hinweis) und Produkt-Feedback. Verdrahte den Today-Screen so, dass max. 1 Haupt-Shop-Empfehlung erscheint, und füge dezente Animationen hinzu (Score-to-Cart-Flow, weich expandierende Begründung, gleitendes Cart-Sheet, animierter Wallet-Credit) inklusive einer kleinen Feedback-Loop-Visualisierung (Score-Trigger → Empfehlung → Nutzung → Feedback → Score-Impact). Bestehende Bewegungs-Constraints einhalten (Reanimated/SVG/Gradient/Blur, keine Skia/Three.js, Haptik no-op auf Web).

## Relevant files
- `artifacts/health-coach/app/shop.tsx`
- `artifacts/health-coach/app/wallet.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx:74-78,401-411`
- `artifacts/health-coach/lib/types.ts:137-146,193-218,416-426`
- `artifacts/health-coach/lib/demoData.ts:330-391`
- `artifacts/health-coach/lib/recommendations.ts:7-36`
- `artifacts/health-coach/lib/scoreEngine.ts:464-520,553-583`
- `artifacts/health-coach/context/FoodLoopContext.tsx:119-154,164-271`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/constants/colors.ts`
