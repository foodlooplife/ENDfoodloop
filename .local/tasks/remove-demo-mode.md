# Demo-Modus komplett entfernen

## What & Why
Die App hat einen vollständigen „Demo-Modus" (Demo-Login, DemoBanner, 90 Tage generierte Fallback-Historie, Demo-Entitlement/Billing-Bypass, simulierte Wearable-Verbindung, aufgeblähte Admin-Dashboard-Zahlen, Fake-Partner-Bewerbungen), der quer durch App und API-Server verbaut ist. Dieser Demo-Modus soll vollständig entfernt werden — mit einer expliziten Ausnahme: die Referenzdaten, die das Buchungspartner-System nutzt (`demoPartners`, seedete Partner-IDs wie `p1`/`p2`, die `DEMO_PARTNER_ID_RE`-Erkennung im API-Server), bleiben unangetastet, da die Buchungslogik real darauf aufbaut. Ebenso bleiben Algorithmus-Test-Fixtures, die `generateHistory` für Score-Engine-Tests nutzen, unangetastet — das sind keine für Nutzer sichtbaren Demo-Daten.

## Done looks like
- Kein „Demo-Konto ansehen"-Login mehr; Nutzer müssen sich echt anmelden, um die App zu verwenden.
- Kein DemoBanner, kein Demo-Settings-Screen, kein Demo-Entitlement- oder Billing-Bypass mehr.
- Ohne Login/echte Daten zeigt die App echte leere Zustände statt synthetischer 90-Tage-Historie, Feed-Posts, Clubs, Events, Buddies, Standardmahlzeiten, Produkte, Wallet-Einträge, Lauf-Pläne, Reha-Fall oder Wrapped-Daten.
- Das Admin-Dashboard zeigt nur echte Zahlen (kein `DEMO_BASELINE`-Aufschlag); die Partner-Bewerbungsübersicht zeigt nur real eingereichte Bewerbungen (kein `DEMO_APPLICATIONS`-Fallback).
- Der Wearable-OAuth-Flow bietet keinen simulierten „demoMode"-Verbindungsweg mehr, wenn Provider-Zugangsdaten fehlen; die zugehörige Simulationslogik im API-Server ist entfernt.
- Billing/Entitlement behandelt `isDemoAccount` nicht mehr als Sonderfall.
- Ausnahme bleibt bestehen: `demoPartners`/seedete Partner-IDs und deren Erkennung im Buchungspartner-System sind vom Umbau ausgenommen.
- Ausnahme bleibt bestehen: Score-Engine-/Algorithmus-Test-Fixtures mit `generateHistory` bleiben unverändert.

## Out of scope
- Das Buchungspartner-System selbst (`demoPartners`, `DEMO_PARTNER_ID_RE`, Partner-Discovery-Fallback) — bewusst ausgenommen.
- Test-Fixtures, die `generateHistory` zur Algorithmus-Validierung nutzen (z. B. Score-Engine-Tests) — bewusst ausgenommen.
- Redesign des Onboarding-/Auth-Flows über das Entfernen des Demo-Einstiegspunkts hinaus.
- Das Droppen der `is_demo_account`-Spalte per DB-Migration ist optional — sicherer ist, die Spalte ungenutzt stehen zu lassen, sofern kein Code mehr darauf zugreift; eine Migration ist nicht zwingend Teil dieser Aufgabe.

## Steps
1. **Demo-Login & Demo-State entfernen** — Den „Demo-Konto ansehen"-Button/Handler im Auth-Screen entfernen, `demoMode`/`demoExpiresAt`-State und die darauf basierende Seeding-Logik aus `FoodLoopContext` entfernen, `useDemoSync`, `DemoBanner` und den `demo-settings`-Screen löschen, und die Auth-Guard-Logik in `app/_layout.tsx` so anpassen, dass nur noch echte Anmeldung Zugriff gewährt.
2. **Demo-Daten-Katalog eindampfen** — `lib/demoData.ts` auf das reduzieren, was das Buchungspartner-System braucht (`demoPartners`), und alle anderen Demo-Kataloge (Feed, Clubs, Events, Buddies, Standardmahlzeiten, Produkte, Wallet, Running, Reha, Wrapped-Bezug) entfernen, die nur zur Demo-Modus-Befüllung dienten. `generateHistory` selbst nur entfernen, wenn keine Tests mehr darauf angewiesen sind — andernfalls nur die App-Runtime-Nutzung (Seeding) entfernen.
3. **Entitlement/Billing/Wrapped-Fallbacks entfernen** — In `entitlementUtils`/`useEntitlement` die automatische „demo"-Berechtigung für nicht angemeldete Nutzer entfernen, im API-Server (`billing.ts`) den `isDemoAccount`-Bypass entfernen, und den Demo-Fallback-Zweig in `useServerWrapped.ts` entfernen.
4. **Profil-UI aufräumen** — Die Demo-Ablauf-Anzeige (Badge/Alert basierend auf `demoExpiresAt`) aus dem Profil-Screen entfernen.
5. **Serverseitige Demo-Auffüllung/-Simulation entfernen** — `DEMO_BASELINE` in `admin.ts`, `DEMO_APPLICATIONS` in `partnerApplications.ts`, den simulierten `demoMode`-Verbindungsweg in `wearableOAuth.ts` sowie `src/lib/health/wearable/demo.ts` samt Aufrufern entfernen und durch echte Leer-/Realdaten-Zustände ersetzen.
6. **Restliche Demo-Verweise aufräumen** — Verbleibende Demo-Modus-UI-Hinweise (z. B. Demo-Styling in `FeatureBadge`, Coach- oder Glossar-Texte, die auf den Demo-Modus verweisen) entfernen oder anpassen, ohne die Buchungspartner-Referenzdaten anzufassen.
7. **Verifizieren** — Vollständigen Workspace-Typecheck sowie die bestehenden Testsuiten (außer den bewusst unangetasteten Score-Engine-/Algorithmus-Fixtures) laufen lassen, um sicherzustellen, dass nichts anderes vom Demo-Modus abhing.

## Relevant files
- `artifacts/health-coach/lib/demoData.ts`
- `artifacts/health-coach/app/(auth)/index.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/hooks/useDemoSync.ts`
- `artifacts/health-coach/app/_layout.tsx`
- `artifacts/health-coach/components/DemoBanner.tsx`
- `artifacts/health-coach/app/demo-settings.tsx`
- `artifacts/health-coach/lib/entitlementUtils.ts`
- `artifacts/health-coach/hooks/useEntitlement.ts`
- `artifacts/health-coach/hooks/useServerWrapped.ts`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/components/FeatureBadge.tsx`
- `artifacts/api-server/src/routes/admin.ts`
- `artifacts/api-server/src/routes/partnerApplications.ts`
- `artifacts/api-server/src/routes/wearableOAuth.ts`
- `artifacts/api-server/src/lib/health/wearable/demo.ts`
- `artifacts/api-server/src/lib/billing.ts`
- `lib/db/src/schema/users.ts`
