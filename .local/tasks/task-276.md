---
title: Admin- & Operating-Dashboard (Users/Revenue, Moderation, Feature-Flags)
---
# Admin- & Operating-Dashboard

## What & Why
Kapitel 09 des Bauplans verlangt ein Admin/Operating-Layer. Aktuell existiert nur ein minimaler `GET /admin/users`-Route-Stub und keine UI. Es fehlen: ein Admin-Dashboard (Users/Partners/Sessions/Revenue), Admin-gesteuerte Partner-Empfehlungen & Reward-Trigger sowie Moderation, Privacy-Requests und Feature-Flags. Dies lebt im bestehenden B2B-Web (`artifacts/partner-dashboards`) plus Server-Routen.

## Done looks like
- Ein Admin-Bereich im B2B-Web zeigt aggregierte Kennzahlen: Users, Partners, Sessions und Revenue (deterministisch/Demo, n≥10-Regel respektiert wo personenbezogen).
- Admin kann Partner-Empfehlungen kuratieren und Reward-Trigger auslösen (an die bestehende Rewards-/Partner-Logik angebunden).
- Moderations-Queue für gemeldete Inhalte, eine Übersicht offener Privacy-Requests und ein Feature-Flag-Schalter sind nutzbar.
- Zugriff ist rollen-/auth-geschützt (bestehendes Auth-/Rollenmodell nutzen).
- Server-Routen sind über die OpenAPI-Spec definiert und Zod-validiert; Typecheck grün.

## Out of scope
- Echte Zahlungs-/Auszahlungsabwicklung an Partner.
- Vollständiges Rechte-Granularitäts-System über die bestehenden Rollen hinaus.

## Steps
1. **Admin-Server-Routen** — Vorhandene `admin`-Routen erweitern (Users/Partners/Sessions/Revenue-Aggregation, Reward-Trigger, Privacy-Requests, Feature-Flags) via OpenAPI-Spec + Zod, rollen-geschützt.
2. **Admin-Übersicht (B2B-Web)** — KPI-Dashboard im partner-dashboards-Web mit Users/Partners/Sessions/Revenue.
3. **Partner-Empfehlungen & Reward-Trigger** — Admin-Oberfläche zum Kuratieren von Partner-Empfehlungen und Auslösen von Reward-Triggern.
4. **Moderation & Privacy-Requests** — Moderations-Queue für gemeldete Inhalte + Liste offener Privacy-/DSGVO-Anfragen mit Bearbeitungsstatus.
5. **Feature-Flags** — Einfache Flag-Verwaltung (an/aus) mit serverseitiger Persistenz.
6. **Auth-Gate & Verifikation** — Admin-Rolle absichern; Routen + UI typechecken und durchklicken.

## Relevant files
- `artifacts/api-server/src/routes/admin.ts`
- `artifacts/partner-dashboards/src/pages`
- `artifacts/partner-dashboards/src/lib/privacy.ts`
- `artifacts/api-server/src/routes/privacy.ts`
- `artifacts/health-coach/lib/rewardsEngine.ts`
- `lib/api-spec`