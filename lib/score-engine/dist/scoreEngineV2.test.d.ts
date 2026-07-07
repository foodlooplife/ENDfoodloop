/**
 * Score-Engine v2 regression tests (Task #1046).
 *
 * Covers what scoreEngine.snapshot.test.ts (health-coach) does not:
 *   - dynamic confidence reweighting of pillar weights (Kap. 8)
 *   - safety caps & penalties (Kap. 9.2): biologicalScoreCapped,
 *     recoverMovePenaltyApplied, moveIntenseBlocked, recoverPriorityBoost
 *   - the cross-pillar rulebook (Kap. 10)
 *   - topDriver / topBlocker / bestNextAction presence on every score
 *   - the recommendation utility formula + guardrail filters + red-flag
 *     override (Kap. 11)
 *   - full action-card field contract (Kap. 11.2)
 *
 * Runner: node --import tsx --test (same convention as the health-coach app).
 */
export {};
//# sourceMappingURL=scoreEngineV2.test.d.ts.map