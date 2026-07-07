# Partner-Onboarding komplett ausbauen

## What & Why
FoodLoop braucht ein vollständiges, Lieferando-analoges Partner-Ökosystem: eine öffentliche Landingpage mit geführtem Multi-Step-Wizard zur Partnerregistrierung, einen Admin-Approval-Flow im Admin-Dashboard, einen vollständigen Self-Service-Profil-Builder für genehmigte Partner, und eine Instagram-artige Partnerseite in der FoodLoop-App. Das gesamte System ist Apple-Qualität, streng schwarz/weiß, auf Deutsch.

## Done looks like
- Jeder potenzielle Partner besucht `/partners/` (öffentlich, kein Login) und sieht eine Premium-Landingpage mit „Jetzt Partner werden"-CTA
- Ein 6-Schritte-Wizard (Partnertyp → Unternehmensdaten → Angebot & Services → Fotos & Branding → Dokumente → Bestätigung) führt durch die Registrierung — Clerk-Signup ist inline integriert, kein separater Login-Screen
- Die fertige Bewerbung landet in der DB und erscheint sofort als neuer Badge-Eintrag in der `/applications`-Seite des Admin-Dashboards
- Admins können Bewerbungen reviewen, Notizen hinzufügen, genehmigen oder ablehnen; der Partner erhält eine automatische E-Mail (via Resend) mit dem Ergebnis
- Genehmigte Partner sehen nach dem Login ein vollständiges Profil-Setup analog zu einem Lieferando-Restaurant-Setup: Hero-Bild, Galerie, Beschreibung, Öffnungszeiten, Buchungsslots, Angebote mit Preisen, Kategorien, Social-Links
- Es gibt eine Live-Vorschau innerhalb des Profil-Editors, die zeigt wie das Profil in der App aussehen wird
- In der FoodLoop-App (Connect-Tab) gibt es eine Partner-Profilseite pro Partner: Instagram-artiger Aufbau mit Hero, Bio, Service-Cards, Bewertungen (aggregiert) und Buchungs-CTA
- Alles monochrom schwarz/weiß, Apple-Qualität, Premium-Typografie, Blur/Glass-Effekte

## Out of scope
- Echtes Zahlungssystem für Buchungen (nur Buchungsanfrage-Flow, kein Checkout)
- Bewertungs-Eingabe durch User (nur Darstellung aggregierter Werte)
- Native Push-Notifications für Partner
- Multi-Standort-Verwaltung (ein Partner = ein Standort)

## Steps

### Phase 1 — Datenmodell & API

1. **DB-Schema erweitern** — Neue Tabellen: `partner_applications` (Bewerbungs-Rohdaten, Status pending/approved/rejected, Admin-Notizen, Timestamps) und `partner_profiles` (vollständige Profildaten: Hero-URL, Galerie, Beschreibung, Öffnungszeiten als JSON, Services-Array, Social-Links, Kategorien, publishedAt). `partner_applications` referenziert die Clerk-User-ID. Migration als Inline-Migration zu `@workspace/db` hinzufügen.

2. **OpenAPI-Routen definieren** — Neue Endpoints in `@workspace/api-spec`:
   - `POST /api/partners/apply` — öffentlich (kein Auth), nimmt Bewerbungs-Payload an, legt `partner_application` an, sendet Bestätigungs-Mail an Bewerber via Resend
   - `GET /api/partners/applications` — Admin-only, listet alle Bewerbungen mit Status-Filter
   - `PATCH /api/partners/applications/:id` — Admin-only, setzt Status + Notiz, sendet Ergebnis-Mail an Partner via Resend
   - `GET /api/partners/:id/profile` — öffentlich, gibt Profil-Daten zurück (für App + Vorschau)
   - `PUT /api/partners/:id/profile` — Partner-only (eigene ID), vollständige Profil-Upsert
   - `GET /api/partners` — öffentlich, paginierte Partnerliste für Connect-Tab (approved + published only)
   - Codegen danach ausführen (`pnpm --filter @workspace/api-spec run codegen`)

3. **Server-Routen implementieren** — Route-Handler für alle obigen Endpoints in `artifacts/api-server/src/routes/partners.ts`. Zod-Validierung via generierte Schemas. Admin-Middleware (`requireRole('admin')`) für Admin-Endpoints. Partner-Middleware (Clerk Auth + eigene Partner-ID-Prüfung) für Profil-PUT. Resend-Integration: Bestätigungs-Mail bei Bewerbung, Genehmigungs-/Ablehnungs-Mail bei Admin-Entscheidung (HTML-Templates, monochrom, FoodLoop-Branding).

### Phase 2 — Öffentliche Landingpage & Wizard

4. **Partner-Landingpage** — Neue Route `/` (oder `/partners/` je nach artifact-Routing) als öffentliche Seite in `artifacts/partner-dashboards`. Lieferando-analoger Aufbau: großes Hero mit „Partner werden bei FoodLoop" Headline, 3-spaltige Vorteils-Kacheln (Reichweite, Analytics, Buchungen), Social-Proof-Sektion (Partnerzahlen, Testimonials als Platzhalter), prominenter „Jetzt bewerben"-Button. Streng schwarz/weiß, Apple-Typografie (SF Pro-ähnlich), Glassmorphism-Elemente.

5. **Multi-Step-Wizard — Schritt 1–3** — Wizard-Container mit persistentem Progress-Indicator (Schritt x von 6, Step-Labels sichtbar). 
   - Schritt 1 „Partnertyp": Kachel-Auswahl (Studio/Gym, Physio/Therapie, Ernährung/Coaching, Run Club, Corporate, Sonstiges) — jeweils mit Icon, Beschreibung, Beispiel-KPIs.
   - Schritt 2 „Unternehmensdaten": Firmenname, Adresse (mit Geocoding-Vorschau), Telefon, Website, Gründungsjahr, Anzahl Mitarbeiter, Steuer-ID.
   - Schritt 3 „Angebot & Services": Dynamische Liste von Services (Name, Beschreibung, Dauer in Minuten, Preis, Kategorie). Services können hinzugefügt/entfernt werden. Öffnungszeiten-Grid (Mo–So, von/bis, geschlossen-Toggle).

6. **Multi-Step-Wizard — Schritt 4–6** — 
   - Schritt 4 „Fotos & Branding": Hero-Bild-Upload (Base64 oder URL-Input), Galerie-Upload (bis zu 6 Bilder), Beschreibungstext (max. 500 Zeichen, Live-Counter), Instagram/Website-Links. Live-Vorschau zeigt bereits wie das Profil aussehen wird.
   - Schritt 5 „Dokumente": Upload-Felder für Gewerbeanmeldung und Qualifikationsnachweise (File-Input → Base64, gespeichert als Referenz). Datenschutz-Checkbox (DSGVO), AGB-Checkbox.
   - Schritt 6 „Bestätigung": Clerk-SignUp-Form inline eingebettet (E-Mail + Passwort) oder „Bereits registriert → Einloggen". Bei bestehendem Account direkt weiter. Submit sendet alle gesammelten Wizard-Daten an `POST /api/partners/apply`. Erfolgs-Screen mit Statusseite-Link.

7. **Bewerbungsstatus-Seite** — Route `/partner/status` (hinter Clerk-Auth): Zeigt den aktuellen Status der Bewerbung (ausstehend → in Prüfung → genehmigt/abgelehnt) als vertikale Timeline, ähnlich einem Lieferando-Status-Tracker. Bei Genehmigung: direkter Link zum Profil-Builder. Bei Ablehnung: Ablehnungsgrund + Möglichkeit zur erneuten Bewerbung.

### Phase 3 — Admin-Approval-Flow

8. **Admin-Dashboard `/applications` erweitern** — Die bestehende `ApplicationsPage` in `artifacts/admin-dashboard` wird auf echte API-Daten umgestellt (orval-generierte Hooks statt Mock-Daten). Sidebar-Badge für neue/ausstehende Bewerbungen (Polling alle 30s). Jede Bewerbung zeigt: Unternehmensname, Typ, Eingangsdatum, Status-Badge. Detail-Drawer: alle Bewerbungsfelder, hochgeladene Dokumente (Link), Admin-Notiz-Feld, zwei Buttons „Genehmigen" + „Ablehnen". Optimistisches UI-Update nach Entscheidung.

### Phase 4 — Partner-Profil-Builder

9. **Profil-Builder-Interface** — Route `/partner/profile` (hinter Clerk-Auth, nur approved Partners) baut auf dem bestehenden `PartnerProfilePage` auf. Vollständiger Editor: Hero-Bild-Swap, Galerie-Manager (drag-reorder, add/remove), Bio-Editor mit Live-Zeichenzähler, Öffnungszeiten-Grid editierbar, Services-Liste (add/edit/delete/reorder), Social-Links, Buchungsslot-Konfiguration (Puffer zwischen Buchungen, max. gleichzeitige Buchungen, Vorlaufzeit). Alle Änderungen auto-saved (debounced PUT). „Veröffentlichen"-Toggle oben rechts (published = in App sichtbar).

10. **Live-Vorschau im Profil-Builder** — Rechte Seitenpanel (Desktop) oder unteres Sheet (Mobile) zeigt eine 1:1-Simulation der App-Ansicht des Partnerprofils. Aktualisiert sich bei jeder Eingabe. Switcher: „App-Ansicht" vs. „Web-Ansicht".

### Phase 5 — FoodLoop-App Partnerseite

11. **Partner-Profil-Screen in der App** — Neuer Screen `app/partner/[id].tsx` in `artifacts/health-coach`. Instagram-artiger Aufbau: Fullscreen-Hero-Bild mit Gradient-Overlay und Partner-Name/Typ, darunter scrollbare Content-Sektion: Bio, Öffnungszeiten (heute hervorgehoben), Services-Cards (Preis, Dauer, Buchungs-CTA), Galerie-Grid (3-spaltig), About-Sektion. Streng monochrom, Reanimated-Einblend-Animationen (respektiert `useReducedMotion`).

12. **Buchungs-CTA im App-Screen** — „Termin buchen"-Button am Bottom fixiert. Tippt der User darauf, öffnet ein Bottom-Sheet mit Service-Auswahl → Slot-Auswahl (Kalender-Grid für verfügbare Zeiten) → Bestätigung → Buchungsanfrage geht via API. Kein Payment-Flow, nur Anfrage mit Status-Feedback.

13. **Partner-Kacheln im Connect-Tab** — Die bestehende Connect/Discover-Sektion zeigt Partner als horizontale Card-Reihe (mit Kategorie-Filter-Chips oben). Tap auf eine Card → navigiert zu `app/partner/[id]`. Daten kommen von `GET /api/partners`.

## Relevant files
- `artifacts/partner-dashboards/src/App.tsx`
- `artifacts/partner-dashboards/src/components/layout.tsx`
- `artifacts/partner-dashboards/src/lib/data.ts`
- `artifacts/partner-dashboards/src/pages/PartnerApplyPage.tsx`
- `artifacts/partner-dashboards/src/pages/PartnerProfilePage.tsx`
- `artifacts/partner-dashboards/src/pages/PartnerStatusPage.tsx`
- `artifacts/admin-dashboard/src/pages/ApplicationsPage.tsx`
- `artifacts/admin-dashboard/src/App.tsx`
- `artifacts/admin-dashboard/src/components/layout.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/api-server/src/routes/`
- `lib/db/src/schema.ts`
- `.agents/memory/mail-service.md`
- `.agents/memory/clerk-auth-foodloop.md`
- `.agents/memory/partner-dashboards-admin.md`
- `.agents/memory/post-merge-migrations.md`
