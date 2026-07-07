# Community-Feed: Echter Backend

## What & Why
Die Community/Connect-Funktionen (Posts, Kommentare, Reaktionen, Follows) sind aktuell rein lokal (AsyncStorage). Posts sind für andere Accounts unsichtbar. `/api/community` und `/api/connect/feed` existieren als leere Stubs. Für eine publishbare App müssen Posts server-seitig gespeichert und allen verbundenen Nutzern angezeigt werden.

## Done looks like
- Ein Nutzer erstellt einen Post → andere Accounts sehen ihn im Feed
- Likes/Reaktionen und Kommentare sind für alle sichtbar, die dem Autor folgen oder im globalen Feed sind
- Follow-Beziehungen zwischen Accounts sind serverseitig persistiert
- Der „Für dich"- und „Following"-Tab zeigen echte Server-Daten statt Demo-Posts
- Gemeldete Posts werden für alle Clients ausgeblendet (serverseitig)
- Demo-Posts aus `demoConnectPosts` bleiben als Fallback für nicht eingeloggte / Demo-Nutzer

## Out of scope
- Real-time WebSockets / Live-Feed-Updates (Polling reicht für v1)
- DMs / direktes Messaging zwischen Nutzern
- Push-Notifications für Community-Aktionen (separater Task #130/#131)
- KI-gestütztes Matching / RPI-Leaderboard-Backend (bleibt deterministic client-side)

## Steps

1. **DB-Schema** — Neue Tabellen: `community_posts` (id, user_id, type, content, created_at, hidden_at), `community_reactions` (post_id, user_id, type), `community_comments` (id, post_id, user_id, content, created_at), `community_follows` (follower_id, followee_id), `community_reports` (post_id, user_id, reason). Migration inline anhängen.

2. **OpenAPI-Spec** — Endpunkte definieren: `GET /api/community/feed` (paginated, ?tab=foryou|following), `POST /api/community/posts`, `DELETE /api/community/posts/:id`, `POST /api/community/posts/:id/reactions`, `POST /api/community/posts/:id/comments`, `POST /api/community/follows/:userId`, `DELETE /api/community/follows/:userId`, `POST /api/community/posts/:id/report`. Codegen ausführen.

3. **API-Server-Routen** — Die Stub-Routes in `src/routes/community.ts` und `src/routes/connect.ts` mit echten Handler-Implementierungen befüllen. Auth-Guard (`requireAuth`) auf allen Write-Endpoints. Feed aggregiert Posts von gefolgten Usern + globale Posts sortiert nach `created_at`. Report markiert `hidden_at` serverseitig.

4. **App: `useConnectStore` auf Server umstellen** — Write-Operationen (Post erstellen, Reaktion, Kommentar, Follow) rufen die neuen API-Routen auf. Lokaler optimistischer State bleibt für UX-Snappiness, wird aber bei Fehler zurückgerollt. AsyncStorage als Offline-Cache beibehalten (nicht löschen).

5. **App: Feed-Fetch** — `Feed.tsx` und `discover.tsx` rufen `GET /api/community/feed` auf (via generiertem orval-Hook). Demo-Posts bleiben als Fallback, wenn der User im Demo-Modus ist (`is_demo_account`) oder kein Netz hat.

6. **Smoke-Test** — Vitest-Integrations-Test: zwei Fake-User, User A postet, User B's Feed enthält den Post. Report-Flow: Post wird nach Report für beide verborgen.

## Relevant files
- `artifacts/api-server/src/routes/community.ts`
- `artifacts/api-server/src/routes/connect.ts`
- `artifacts/api-server/src/app.ts`
- `artifacts/health-coach/hooks/useConnectStore.ts`
- `artifacts/health-coach/components/connect/Feed.tsx`
- `artifacts/health-coach/components/connect/CreatePostSheet.tsx`
- `artifacts/health-coach/components/connect/PostCard.tsx`
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/lib/demoData.ts`
- `lib/db/src/schema.ts`
- `lib/api-spec/openapi.yaml`
