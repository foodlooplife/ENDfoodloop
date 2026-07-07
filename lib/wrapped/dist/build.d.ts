import type { WrappedData, WrappedInput, WrappedPeriodKind } from "./types";
export declare const WRAPPED_ACCENTS: {
    readonly intro: "#5B5BFF";
    readonly recover: "#7C5BFF";
    readonly move: "#FF6B5B";
    readonly fuel: "#1FB87A";
    readonly mind: "#2FA8FF";
    readonly streak: "#FF8A3D";
    readonly community: "#FF4D8D";
    readonly rewards: "#F4C53D";
    readonly summary: "#111111";
};
export declare function wrappedPeriodLabel(kind: WrappedPeriodKind, key: string): string;
/** Period key for the calendar period containing `date`. */
export declare function currentPeriodKey(kind: WrappedPeriodKind, date?: Date): string;
/** Period key for the period that just ENDED relative to `date` (for emails). */
export declare function previousPeriodKey(kind: WrappedPeriodKind, date?: Date): string;
/** True when the ISO day belongs to the given period key. */
export declare function dateInPeriod(kind: WrappedPeriodKind, key: string, isoDay: string): boolean;
/**
 * Build the deterministic Wrapped deck. Pure function: identical input always
 * yields an identical deck. The score is only ever READ here — never recomputed.
 */
export declare function buildWrapped(input: WrappedInput): WrappedData;
//# sourceMappingURL=build.d.ts.map