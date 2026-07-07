# Connect Tab – vollständige Umsetzung des Konzepts

## What & Why
Der Connect-Tab wird vollständig nach dem Konzeptdokument (17.06.2026) neu aufgebaut. Die aktuelle Implementierung hat zu viele Sub-Tabs, andere Struktur und weicht visuell und funktional stark vom Konzept ab. Ziel ist ein Health-Intelligence-Layer mit genau drei Sub-Tabs (Entdecken · Gebucht · Empfehlen), überarbeiteten Partner-Profilen, einem überarbeiteten Buchungsflow und einem neuen Bewertungsflow.

**Farb-Hinweis:** Das Konzept beschreibt „sage-grün" für Loop-Match-Akzente. Da FoodLoop streng monochrom (schwarz/weiß) ist, werden alle sage-grünen Elemente in Graustufen übersetzt: leichte Grau-Hintergründe (`g1`/`g2`) für Highlighted-Blöcke, `g4`/`g5` Rahmen für Karten, schwarze Symbole/Text wo grüne Akzente stehen. Status-Chips: positiv = dunkle Pille (nahezu schwarz), neutral = helles Grau mit dunklem Text.

## Done looks like
- Connect hat genau drei gleichbreite Sub-Tabs: **Entdecken · Gebucht · Empfehlen**; der aktive Tab ist schwarz unterstrichen
- **Entdecken**: Links ein Standort-Button (Pin-Icon + Stadtname „München"), mittig Suche „Studio, Sportart oder Ort suchen", rechts ein Filter-Icon; darunter horizontale Kategorie-Chips (Alle · Yoga · Fitness · Pilates · Recovery · Laufen · Calisthenics); ein „Für dich empfohlen"-Toggle (Standard AN) mit Erklärungszeile; eine Map-Karte (statisches Map-Bild via bestehendem Google-Maps-Proxy mit markierten Partnern); eine Partnerliste mit Match-Dot-Badge, „IN DEINER NÄHE"-Header und Karte-Link; am Ende der Liste eine „Dein Studio ist nicht dabei?"-Karte
- **Loop-Match-Karte**: expandierbar via Chevron + „Warum?"; ausgeklappt zeigen drei Datenpunkte (Recovery-Score, letzte intensive Einheit, Wochenziel) mit Icon + Titel + Status-Chip + Erklärtext; optionaler Amber-Hinweis-Block wenn Bedingungen leicht abweichen; Button „Diese Empfehlung passt nicht" öffnet Feedback-Sheet mit Auswahl-Chips
- **Partnerprofil**: Header mit Zurück/Teilen, quadratisches Icon + Name + Kategorie-Badge + anklickbare Adresse; kursive Bio; Loop-Match-Block (kollabierbar, drei Datenpunkte wie oben mit Status-Chips ohne Rot/Orange); Sessions-Sektion „VERFÜGBARE SESSIONS" mit bis zu 10 Sessions / 3 Tage voraus, jede aufklappbar mit Beschreibung + „Jetzt Buchen"-CTA
- **Buchungsflow**: Stornierungshinweis (heller Hintergrund); optionale partnertyp-spezifische Felder (Name/Tel/Erfahrungslevel/Gesundheitshinweise); Bestätigungsscreen mit „Zu meinen Buchungen"-Button
- **Gebucht**: Buchungen chronologisch absteigend, gruppiert durch Uppercase-Label (HEUTE · GESTERN · DIESE WOCHE · LETZTE WOCHE · LETZTER MONAT · Monatsname Jahr); aktive (bevorstehende) und vergangene Buchungen klar getrennt; „Bewerten →"-Button bei vergangenen Sessions
- **Bewertungsflow**: Einziger scrollbarer Screen (kein Schritt-Wechsel); Emoji-Tap für Gesamtbewertung (4 Optionen); adaptive „WAS HÄTTE BESSER SEIN KÖNNEN?"-Sektion erscheint nur bei „Nicht gut" / „Okay" (max. 2 Chips: Trainer · Atmosphäre · Uhrzeit · Dauer · Niveau · Location · Preis-Leistung); „Wie geht's dir nach der Session?"-Frage mit 4 Emoji-Optionen + Sub-Erklärung (Nicht gut / Müde / Ausgepowert / Energiegeladen); optionales Freitextfeld; „Überspringen" = kein Datentransfer, Button bleibt; „Bewertung absenden" → „Bewertet ✓"
- **Empfehlen-Tab**: Zweistufig — Einstiegsscreen mit Hero-Text „Dein Top-Studio fehlt?", Erklärung, CTA-Button „Partner empfehlen +", darunter „Deine Empfehlungen" mit Statuskarten (Eingegangen/Aktiviert); Formular als eigener Screen (Zurück-Pfeil, Titel „Partner empfehlen"), Pflichtfelder: Kategorie + Name, Optional: Stadt, Adresse, Website, Beschreibung

## Out of scope
- Echter Standort-Zugriff (GPS): Demo-Stadtname „München" ist fest/persistent via AsyncStorage; City-Selection-Screen zeigt eine kurze fixe Liste
- Echte Google-Maps-Kachel ist bereits via Proxy implementiert; keine neue Map-Bibliothek
- Belohnungsausschüttung bei Partnerempfehlung (Punkte-Logik existiert bereits im Rewards-System; die Verknüpfung zur Empfehlung kommt in einem späteren Task)
- Neue Backend-Endpoints; alles Demo-Daten aus `lib/demoData.ts` und `lib/loopMatch.ts`
- Push-Notifications wenn ein empfohlener Partner aktiviert wird

## Steps

1. **Sub-Tab-Struktur vereinfachen** — `app/(tabs)/discover.tsx` auf genau drei Sub-Tabs reduzieren: Entdecken, Gebucht, Empfehlen. Die bestehende Mehr-Tab-Struktur (Für dich, Orte, Gruppen, Challenges) entfernen. State, Routing via `?sub=` und der Sub-Tab-Header bleiben als Pattern erhalten.

2. **Entdecken: Kopfzeile (Standort + Suche + Filter)** — Obere Zeile mit drei Segmenten: Links ein Standort-Button (Pin-Icon + Stadtname aus AsyncStorage, Standard „München"); Mitte Suche mit Placeholder „Studio, Sportart oder Ort suchen"; rechts Filter-Icon. Standort-Tap öffnet einen minimalen City-Selection-Screen (feste Liste: München, Berlin, Hamburg, Köln, Frankfurt). Filter-Tap öffnet ein einfaches Bottom-Sheet mit Sortierung (Bester Match / Entfernung / Preis) und Preisfilter.

3. **Entdecken: Kategorie-Chips + „Für dich empfohlen"-Toggle** — Horizontal scrollbare Chips (Alle · Yoga · Fitness · Pilates · Recovery · Laufen · Calisthenics); darunter eine Toggle-Zeile „Für dich empfohlen" (Standard AN) mit grauem Erklärtext „Passende Sessions werden hervorgehoben und nach oben sortiert". Beim Deaktivieren des Toggles entfällt die Match-Sortierung und alle Partner werden ohne Highlight angezeigt.

4. **Entdecken: Map-Karte** — Statische Karten-Kachel (bestehendes Google-Maps-Proxy-Pattern aus `lib/googleMaps.ts`) zeigt Münchner Karte mit 3–5 markierten Demo-Partnern als schwarze Pins. Tipp auf die Karte navigiert später zur Vollbild-Karte (vorerst Modal-Placeholder „Karte – demnächst verfügbar").

5. **Entdecken: Partnerliste mit Match-Dot + Highlight-Karte** — „IN DEINER NÄHE" Uppercase-Header mit „Karte →"-Link rechts. Wenn Toggle AN: Erste Karte ist die Loop-Match-Empfehlungskarte (größere Hervorhebung, eingebetteter „Warum?"-Aufklapper mit drei Datenpunkten aus `lib/loopMatch.ts`; alle Farb-Akzente monochrom). Folgende Partnerkarten aus bestehenden Demo-Daten mit Match-Dot-Badge (kleiner schwarzer Punkt oben rechts wenn Session-Match). Am Ende der Liste die „Dein Studio ist nicht dabei?"-Karte mit „Partner empfehlen →"-Button (navigiert zu Empfehlen-Tab).

6. **Partnerprofil überarbeiten** (`app/partner/[id].tsx`) — Header: Zurück + mittig Name + Teilen-Icon rechts. Partner-Header-Block: quadratisches Icon (abgerundete Ecken, `g1` Hintergrund, Kategorie-Icon), Name groß fett, Kategorie-Badge (dunkle Pille), Adresse mit Pin-Icon (tippbar → öffnet Maps). Kursive Bio. Loop-Match-Block (kollabierbar) mit drei Datenpunkten (Recovery-Score / letzte intensive Einheit / Wochenziel) aus `lib/loopMatch.ts`; Status-Chips: positiver Faktor = dunkle Pille, neutral = helles Grau; optionaler Amber/Grau-Hinweisblock wenn Schlaf-Score unter Durchschnitt. Feedback-Button + Bottom-Sheet mit Chips (Kopfweh · Muskelkater · Zu müde · Schon trainiert · Was anderes · Anderer Grund) + optionales Textfeld.

7. **Sessions-Sektion im Partnerprofil** — „VERFÜGBARE SESSIONS"-Header links + „Termin finden"-Button rechts. Bis zu 10 Sessions (max. 3 Tage voraus: Heute/Morgen/Übermorgen + Uhrzeit + Dauer + Freie Plätze). Jede Session-Zeile ist aufklappbar: zeigt kurze sessionspezifische Beschreibung (z.B. „Fokus: Stretching & Mobility – ideal für Erholungstage") + „Jetzt Buchen"-Button im ausgeklappten Zustand. Daten kommen aus bestehendem Demo-Sessions-Array der Partner.

8. **Buchungsflow anpassen** (`app/book.tsx`) — Stornierungshinweis (heller `g1`-Hintergrund, ⓘ-Icon, Text „Kostenlose Stornierung bis 24h vor Beginn"). Optionale zusätzliche Felder basierend auf `partner.type`: physiotherapy → Gesundheitliche Hinweise (freiwillig), outdoor → Telefonnummer, class-based → Erfahrungslevel. Buchungsbestätigungsscreen: grüner (monochrom: schwarzer) Haken + Partnerdetails + Datum/Zeit + „Zu meinen Buchungen"-Button → navigiert zu `?sub=gebucht`.

9. **Gebucht-Tab überarbeiten** — Chronologische absteigende Sortierung mit Gruppen-Uppercase-Headern: HEUTE / GESTERN / DIESE WOCHE / LETZTE WOCHE / LETZTER MONAT / dann Monatsname + Jahr. Aktive (bevorstehende) Buchungen oben mit Stornieren-Button; vergangene Buchungen darunter mit „Bewerten →"-Button. Bereits bewertete Sessions zeigen „Bewertet ✓" anstelle des Buttons.

10. **Bewertungsflow überarbeiten** (`app/rate.tsx`) — Einziger scrollbarer One-Pager. „Überspringen" oben rechts (kein Datentransfer, keine Statusänderung). Frage 1: Emoji-Tap Gesamtbewertung (4 Optionen als große Kacheln). Adaptive Sektion „WAS HÄTTE BESSER SEIN KÖNNEN?" erscheint nur bei „Nicht gut"/„Okay" (Chips, max 2 wählbar). Frage Intensität: Single-Choice-Buttons. Frage „Wie geht's dir?": 4 Emoji-Optionen mit Sub-Erklärung (Nicht gut → „Schmerzen oder Unwohlsein" / Müde → „Normal – gehört dazu" / Ausgepowert → „Positiv erschöpft" / Energiegeladen → „Hätte noch mehr geschafft"). Optionales Freitextfeld. „Bewertung absenden" → schreibt Rating via bestehendem `rateBooking` in Context, navigiert zurück, Button wird „Bewertet ✓".

11. **Empfehlen-Tab** — Einstiegsscreen: zentrierter Hero-Text „Dein Top-Studio fehlt?", Erklärungszeile, einzelner CTA-Button „Partner empfehlen +". Darunter falls Empfehlungen vorhanden: „DEINE EMPFEHLUNGEN" mit Statuskarten (Eingegangen / Aktiviert). Formular-Screen (eigene Route `app/recommend-partner.tsx`): Zurück-Pfeil, Titel „Partner empfehlen"; Pflichtfelder Kategorie-Picker + Name; optionale Felder Stadt, Adresse, Website, Beschreibung; „Absenden"-Button → persistiert via AsyncStorage in `FoodLoopContext` (`partnerRecommendations`), navigiert zurück zum Empfehlen-Tab.

12. **`lib/loopMatch.ts` anpassen** — Sicherstellen dass `loopFactors` exakt drei Datenpunkte liefert (Recovery-Score / letzte intensive Einheit / Wochenziel) mit dem neuen `statusKind: "positive" | "neutral"` Feld (nie `"negative"`), das die Status-Chip-Farbe steuert. `loopReasonShort` bleibt für die eingeklappte Hero-Zeile.

13. **`components/connect/parts.tsx` aktualisieren** — `LoopFactorList` und `LoopMatchHero` auf das neue Chip-System (positive = dunkle Pille, neutral = helles Grau) anpassen; `PartnerCard` um Match-Dot-Badge erweitern; neue `SessionRow`-Komponente (aufklappbar) hinzufügen; `CategoryChips`-Komponente für die horizontale Chips-Leiste.

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/partner/[id].tsx`
- `artifacts/health-coach/app/book.tsx`
- `artifacts/health-coach/app/rate.tsx`
- `artifacts/health-coach/components/connect/parts.tsx`
- `artifacts/health-coach/components/connect/Gebucht.tsx`
- `artifacts/health-coach/components/connect/Empfehlen.tsx`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
