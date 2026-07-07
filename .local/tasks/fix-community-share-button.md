# Fix „In der Community Teilen"-Button

## What & Why
Der „In der Community Teilen"-Button in `CreatePostSheet` ist in den Pillar-Screens (`pillar/[key].tsx`, `FuelDetailScreen.tsx`) falsch verdrahtet: `onCreatePost={addUserPost}` fügt den Beitrag nur lokal ein, ohne Server-Sync. Der Post geht beim nächsten App-Start verloren und erscheint nicht persistent in der Community. `discover.tsx` macht es richtig — dort wird `store.createPost()` (optimistisch + Server-Sync) aufgerufen.

## Done looks like
- Nutzer drückt „In der Community Teilen" in einem Pillar-Screen (Recover / Move / Fuel / Mind) oder aus dem Fuel-Detail-Screen
- Privacy-Sheet erscheint und nach „Veröffentlichen" erscheint der Toast „Beitrag veröffentlicht!"
- Der Beitrag erscheint im Community-Feed (Discover Tab) und bleibt nach App-Neustart erhalten
- Verhalten ist identisch zu Teilen aus `discover.tsx`

## Out of scope
- Änderungen am `CreatePostSheet`-UI oder den Tagline-/Privacy-Optionen
- Server-seitige Post-Routen (schon vorhanden)
- Teilen aus dem Run-Screen (`run/active.tsx`) — dort ist die Verdrahtung gesondert

## Steps
1. **`useConnectStoreContext` in Pillar-Screen verdrahten** — In `pillar/[key].tsx` den `store` aus `useConnectStoreContext()` holen und `onCreatePost` mit derselben Logik wie in `discover.tsx` implementieren: `store.createPost(body, optimisticPost)` aufrufen, bei Typ `partner_post`/`event` auf `store.addUserPost` fallbacken. `addUserPost`-Import entfernen wenn nicht mehr direkt benötigt.

2. **Gleiches Fix in `FuelDetailScreen`** — In `FuelDetailScreen.tsx` analog zu Schritt 1: `store` aus `useConnectStoreContext()` holen und `onCreatePost` für den Community-Share-Pfad auf `store.createPost()` umstellen.

3. **Typecheck** — `pnpm --filter @workspace/health-coach run typecheck` ausführen und alle Typfehler beheben.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx:136,384-395`
- `artifacts/health-coach/components/pillar/FuelDetailScreen.tsx:165-187,324-328`
- `artifacts/health-coach/app/(tabs)/discover.tsx:463-489`
- `artifacts/health-coach/hooks/useConnectStore.ts:229-277`
- `artifacts/health-coach/context/ConnectStoreContext.tsx`
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx:48-63,150-184`
