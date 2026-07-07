# Fuel: Persönliches Supplement-Protokoll

## What & Why
Das heutige Supplement-Protokoll zeigt nur KI-empfohlene Supplements basierend auf Mikronährstofflücken — der Nutzer kann keinen eigenen Stack definieren. Ziel ist es, dass jeder Nutzer seine eigenen täglichen Supplement-Ziele anlegen kann (z. B. „Kreatin Monohydrat – 2 g/Tag") und das Quick-Tracking exakt auf diese persönlichen Ziele ausgerichtet ist. Außerdem muss sichergestellt werden, dass das Tracking täglich korrekt zurückgesetzt wird.

## Done looks like
- Im Fuel → Track-Tab gibt es einen „+" Button im Supplement-Protokoll, mit dem der Nutzer eigene Supplements anlegen kann (Name, Menge, Einheit: g / mg / ml / IU / Kapsel, optionales Timing).
- Angelegte Supplements erscheinen als Checkliste im Protokoll: Name, Tagesziel (z. B. „2 g"), Einheit und Checkbox.
- Ein Tap auf die Zeile markiert das Supplement als „heute eingenommen" (= vollständige Tagesdosis getrackt) — zweiter Tap macht es rückgängig.
- Die Supplement-Adhärenz (`supplementAdherence`) rechnet sich aus den eigenen Zielen (taken / total); liegt kein eigener Stack vor, greift weiterhin die KI-Empfehlung.
- Jeder neue Kalendertag beginnt mit einer leeren Checkliste — gestern's Häkchen tauchen heute nicht auf (tagesbasiertes Date-Filtering ist bereits in `FuelIntake` vorhanden, wird explizit dokumentiert und mit einem Unit-Test abgesichert).
- Supplements lassen sich per Swipe oder Long-Press-Menü aus dem Stack löschen oder bearbeiten.
- Das Quick-Tracking im `QuickAddFAB` / `QuickLoopSheet` listet die persönlichen Supplements als Schnell-Chips auf (anstelle der generischen Defaults), sobald ein eigener Stack definiert ist.

## Out of scope
- Erinnerungen / Push-Notifications für die Einnahme-Zeitpunkte.
- Tatsächliche Dosis-Splitting innerhalb eines Tages (morgens 1 g + abends 1 g) — ein Tap = volle Tagesdosis.
- Score-Engine ändern: `supplementAdherence` wird bereits korrekt als Score-Treiber verwendet; die Berechnung wird nur auf den eigenen Stack umgestellt, nicht neu gewichtet.
- Supplement-Datenbank / Autovervollständigung aus einer externen Quelle.

## Steps

1. **`CustomSupplement`-Typ in `lib/types.ts`** — Neuen Interface-Typ `CustomSupplement` anlegen (`id`, `name`, `targetAmount`, `unit: "g" | "mg" | "ml" | "IU" | "Kapsel"`, `timing?: string`). `FuelProfile.supplements: string[]` durch `customSupplements?: CustomSupplement[]` ergänzen (abwärtskompatibel: bestehende `supplements`-Strings werden bei der Hydration automatisch migriert).

2. **Context-State & Persistence** — In `FoodLoopContext.tsx` den State `userSupplements: CustomSupplement[]` hinzufügen (persistiert via AsyncStorage, Hydration-Merge mit Default `[]`). Actions anlegen: `addUserSupplement`, `updateUserSupplement`, `removeUserSupplement`. `Persisted`-Interface entsprechend erweitern.

3. **Adherenz-Logik in `pillarEngines.ts` anpassen** — Wenn `userSupplements` übergeben wird und nicht leer ist, berechnet sich `supplementAdherence` als `takenCount / userSupplements.length` aus den heutigen `FuelIntake`-Einträgen mit `kind === "supplement"`. Ohne eigenen Stack bleibt die bisherige KI-Empfehlung aktiv. Einen schlanken Unit-Test hinzufügen, der bestätigt, dass gestern getrackte Einträge (`date !== today`) die Adherenz nicht beeinflussen.

4. **`SupplementTracker`-Komponente in `FuelFeatures.tsx` überarbeiten** — Die Komponente erhält `userSupplements` und die neuen Actions als Props. Stack-Logik: eigene Supplements haben Vorrang vor AI-Empfehlungen. Jede Zeile zeigt Name + Zielangabe (z. B. „2 g") + Checkbox. Swipe-to-delete oder Long-Press öffnet ein Aktions-Menü (Bearbeiten / Löschen). Ein „+" Button am Ende der Liste öffnet ein Bottom-Sheet zum Anlegen eines neuen Supplements (Felder: Name, Menge, Einheit, Timing optional) — streng monochromes Design, keine Farbtöne.

5. **Quick-Tracking in `QuickLoopSheet` / `QuickAddFAB` aktualisieren** — Wenn der Nutzer eigene Supplements definiert hat, erscheinen diese als Schnell-Chips im Supplement-Bereich (statt der generischen „Vitamin D3" etc.). Ein Tap loggt die vollständige Tagesdosis und setzt die Checkbox im Protokoll.

6. **Typecheck & Snapshot-Stabilität** — `pnpm run typecheck` grün; `scoreEngine.snapshot.test.ts` bleibt unverändert (Score-Engine wird nicht angefasst, Snapshot darf nicht driften).

## Relevant files
- `artifacts/health-coach/lib/types.ts:185-195`
- `artifacts/health-coach/lib/pillarEngines.ts:985-1014`
- `artifacts/health-coach/components/pillar/FuelFeatures.tsx:1437-1489`
- `artifacts/health-coach/components/QuickLoopSheet.tsx`
- `artifacts/health-coach/components/QuickAddFAB.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/pillarEngines.test.ts`
