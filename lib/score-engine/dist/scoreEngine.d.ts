import { DayMetrics, PillarKey, ScoreCategory, ScoreResult } from "./types";
export declare function clamp(v: number, min?: number, max?: number): number;
export interface Baseline {
    mean: number;
    std: number;
}
/** EWMA smoothing over a series (most recent last). alpha 0.3. */
export declare function ewma(series: number[], alpha?: number): number;
export declare function categoryOf(total: number): ScoreCategory;
export declare function categoryLabelDE(cat: ScoreCategory): string;
export declare function categoryInterpretation(cat: ScoreCategory): string;
export declare function computeScore(day: DayMetrics, history: DayMetrics[], 
/**
 * Optional small per-pillar adjustment (the Score-to-Cart feedback loop).
 * Defaults to no-op, so the documented deterministic score path and all
 * existing tests are unaffected. Values are already capped by the caller.
 */
pillarImpact?: Partial<Record<PillarKey, number>>): ScoreResult;
/**
 * Deterministic per-day Biological Score series for the trend chart.
 * Recomputes each day's total from that day's own prior 28-day window, so the
 * curve is the genuine engine output over time (not a smoothed proxy).
 * `window` = how many trailing days to return (e.g. 7 / 30 / 90).
 */
export declare function buildScoreSeries(history: DayMetrics[], window: number): {
    date: string;
    total: number;
}[];
export declare const PILLAR_META: Record<PillarKey, {
    label: string;
    sf: string;
    icon: string;
    tagline: string;
}>;
//# sourceMappingURL=scoreEngine.d.ts.map