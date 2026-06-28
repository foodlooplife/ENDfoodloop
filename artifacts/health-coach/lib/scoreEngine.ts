// FoodLoop Biological Score Engine.
//
// The engine now lives in the shared @workspace/score-engine lib so the app and
// the api-server compute the IDENTICAL deterministic score (no drift). It is
// re-exported here so existing `@/lib/scoreEngine` imports keep working.
export * from "@workspace/score-engine";
