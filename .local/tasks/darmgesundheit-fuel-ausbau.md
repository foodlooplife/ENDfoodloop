# Darmgesundheit – Fuel Insights & Track Ausbau

## What & Why
Der Darmgesundheits-Tab unter Fuel wird zu einer vollständigen Feedback-Loop ausgebaut:
Insights zeigen eine nahrungsmittelbasierte Analyse + klappbares Detailpanel mit Empfehlungen und Aktions-Buttons. Der Track-Tab bekommt ein dediziertes Darmgesundheits-Feature mit eigenen Lebensmitteln, Custom-Einträgen, Info-Kreisen und direktem Shop-Link. Der Shop listet beim Aufruf aus dem Darmgesundheits-Kontext gefilterte Produkte und ermöglicht das direkte Hinzufügen zum Schnelltracking.

## Done looks like
- **Insights → Darmgesundheit-Karte**: zeigt eine Zusammenfassung wie Ballaststoff-Coverage, Ferment-Diversität und Präbiotika-Einnahme basierend auf geloggten Lebensmitteln; darunter ein kleiner Info-Kreis (Tooltip/Modal) mit Erklärung warum Darmgesundheit wichtig ist.
- Die Karte ist per Chevron auf-/zuklappbar; im aufgeklappten Zustand sieht der Nutzer detaillierte Lebensmittel-Analyse (welches Lebensmittel wie viel beigetragen hat), eine Empfehlungszeile ("Was du noch tracken könntest") sowie zwei Buttons:
  - **„Jetzt Tracken"** → navigiert direkt zum Track-Tab, scrollt/öffnet das Darmgesundheits-Feature
  - **„Du hast nichts davon zuhause? → Jetzt bestellen"** → öffnet Shop mit vorgefiltertem Darmgesundheits-Sortiment
- **Shop – gefiltertes Darmgesundheits-Sortiment**: Produkte mit `gut_health`-Tag werden zuerst angezeigt; auf der Produkt-Detailseite gibt es den Button **„Zum Darmgesundheitstracking hinzufügen"**, der das Produkt mit optimaler Dosis (Hersteller-Default oder nutzeroptimale Menge) in die Schnelltracking-Liste unter Fuel → Darmgesundheit hängt.
- **Track → Darmgesundheit-Feature**: Listet Quick-Add-Quellen (Kefir, Flohsamenschalen, Inulin etc.) mit kleinem Info-Kreis pro Eintrag (was ist das, warum gut für Darm). Enthält einen **„Eigenes Lebensmittel anlegen"**-Button (Name, Menge, Einheit, Kategorie fermentiert/präbiotisch/ballaststoffreich) → erscheint sofort im Schnelltracking. Enthält außerdem einen **„Im Shop finden"**-Button, der zum gefilterten Shop-Sortiment führt. Custom-Einträge haben keinen Info-Kreis (da nutzerdefiniert).

## Out of scope
- Kein neues Score-Feld oder Score-Neubrechnung – Darmgesundheits-Metriken fließen wie bisher über Ballaststoff/Ferment-Fold-in in den Fuel-Score
- Kein neues Backend-Schema für Custom-Lebensmittel – Persistenz via bestehenden AsyncStorage/Context-Pattern
- Kein echter Kauf-Flow – Shop-Navigation bleibt wie bisher

## Steps

1. **Darmgesundheits-Datenmodell für Context erweitern** – `FoodLoopContext` bekommt eine `gutHealthQuickSources`-Liste (vereint bestehende Demo-Einträge + nutzererstelle Custom-Einträge + via Shop hinzugefügte Produkte) mit Feldern: id, name, unit, amount, category (`fermented`|`prebiotic`|`fiber`), isCustom, infoText?, optimalDose?. Persistenz via AsyncStorage, Merge-default bei Hydrate.

2. **Insights-Karte „Darmgesundheit" neu aufbauen** – In `FuelFeatures.tsx` / `FuelDetailScreen.tsx` die bestehende `GutBrainInsightSection` zur neuen `GutHealthInsightCard` umbauen. Kollabierbare Card (Chevron-Toggle, Reanimated LayoutAnimation) mit: Gut-Score-Überblick, Lebensmittel-Contribution-Liste (jede geloggte Quelle mit Anteil-Tag), Info-Kreis-Button (kleines Modal: warum Darmgesundheit wichtig, max. 3 Sätze auf Deutsch), Empfehlung ("Was noch fehlt"), zwei Action-Buttons unten.

3. **„Jetzt Tracken"-Button verdrahten** – Button in der aufgeklappten Insight-Karte navigiert via `router.push` zum Track-Tab der Fuel-Pillar-Detailseite und öffnet dort automatisch das Darmgesundheits-Akkordeon (über einen URL-param oder Context-Flag `openGutHealth: true`).

4. **„Jetzt bestellen"-Button + Shop-Filter** – Button navigiert zu `/(tabs)/discover` (Shop) mit Query-Param `filter=gut_health`. Der Shop wertet diesen Param aus und setzt den Produktfilter auf `gut_health`-Tag. Produkte werden nach Relevanz für Darmgesundheit sortiert (Produkte mit `gut_health`-Tag zuerst, dann nach bestehender Score-Relevanz).

5. **Produkt-Detail: „Zum Darmgesundheitstracking hinzufügen"** – In `ProductDetailSheet.tsx` / vergleichbarem Sheet: Button erscheint wenn Produkt `gut_health`-Tag hat. Tap ruft `addGutHealthQuickSource(product)` auf (Context-Action aus Schritt 1), nutzt `optimalDose` aus Shop-Produktdaten oder Hersteller-Empfehlung als Default-Amount. Zeigt Bestätigungs-Toast „Zu deinem Darmgesundheits-Tracking hinzugefügt".

6. **Track-Tab – Darmgesundheits-Feature ausbauen** – `GutHealthTracker` in `FuelFeatures.tsx` erhält:
   - Quick-Source-Liste aus Context (`gutHealthQuickSources`) mit Info-Kreis (kleines Inline-Popover/Modal) pro nicht-Custom-Eintrag
   - **„Eigenes Lebensmittel anlegen"**-Button → Bottom Sheet mit Formular (Name, Menge, Einheit, Kategorie) → `addCustomGutHealthSource()` → sofort in Liste + AsyncStorage
   - **„Im Shop finden"**-Button → navigiert zum gefilterten Shop (gleicher Param wie Schritt 4)
   - `openGutHealth`-Flag aus Schritt 3 öffnet das Akkordeon automatisch beim Navigieren

7. **Info-Kreis-Texte für Standard-Quellen** – Statische Erklärungen (Deutsch, 1-2 Sätze) für jede Demo-Quelle (Kefir, Naturjoghurt, Sauerkraut, Tempeh, Kombucha, Flohsamenschalen, Inulin-Pulver, Chicorée, Artischocke) als Konstanten-Objekt in `FuelFeatures.tsx` oder einer neuen `constants/gutHealthInfo.ts`.

8. **Shop-Produkt-Seed um `gut_health`-Tag erweitern** – In `scripts/src/seed-shop-products.ts` die relevanten Produkte (Prebiotic Fiber Blend, Flohsamenschalen, Probiotika etc.) mit `tags: ['gut_health']` und `optimalDose` (Zahl in g/ml + unit) versehen, damit Filter + „Zum Tracking hinzufügen" korrekt greifen.

## Relevant files
- `artifacts/health-coach/components/pillar/FuelFeatures.tsx`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `scripts/src/seed-shop-products.ts`
