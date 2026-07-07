# Connect: Map Availability, Rewards at Checkout, Shop Requests & Travel Multi-Day Plan

## What & Why
Four connected features on the Connect/Shop/Travel surface are incomplete: the map shows static partner data instead of live availability, users can't use reward points at checkout, requested items have no management screen, and the travel plan only shows today's adjustments instead of the full multi-day adaptation arc.

## Done looks like
- **Live partner availability on map (#135):** the Connect map queries the partner API for current opening-hours / availability before rendering pins; unavailable partners show a muted pin; data refreshes on map region change (debounced); no Google Maps API key change needed.
- **Map after location denial (#136):** when the user denies location access, the map falls back to a default city view (from `HealthProfile.city`) with a soft prompt to enable location; no crash, no blank screen.
- **Redeem rewards at checkout (#84):** the Shop checkout sheet shows the user's current point balance and a "Punkte einlösen" toggle that applies available points as a discount before opening Stripe checkout; the redemption is recorded as a ledger entry via the existing rewards engine path.
- **Requested items management (#69):** a "Meine Anfragen" section in the Shop tab lists all items the user has requested (pending/approved/rejected status); users can withdraw a pending request.
- **Travel multi-day adaptation (#87):** the Travel plan screen shows a day-by-day card timeline for the full trip duration (not just today); each card shows the specific sleep/light/caffeine/training adjustments for that day; derived deterministically from `buildTravelPlan` with a day-offset parameter.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- Real-time wearable data during travel.
- New Google Maps API features beyond the existing Static Maps proxy.
- International payment methods for rewards redemption.

## Steps
1. **Live map availability (#135, #136)** — add an `availability` query to the partner API endpoint; update map pin rendering to dim unavailable partners; add location-denied fallback using `HealthProfile.city` as the default center.
2. **Rewards at checkout (#84)** — add a points-balance display and toggle to the Shop checkout sheet; on toggle, call `redeemPoints()` from the rewards engine and pass the discount to the Stripe session creation; record the ledger entry.
3. **Requested items screen (#69)** — add a `myRequests` section in the Shop tab reading from context; show status badges; add a withdraw action that updates request status.
4. **Travel multi-day timeline (#87)** — extend `buildTravelPlan` to accept a `tripDay` offset and return per-day adjustments; render a vertical day-card list on the Travel screen for the full trip duration.

## Relevant files
- `artifacts/health-coach/app/(tabs)/discover.tsx`
- `artifacts/health-coach/app/travel.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/rewardsEngine.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/api-server/src/routes/`
