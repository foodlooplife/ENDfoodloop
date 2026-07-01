import React, { createContext, useContext, useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  TimeRange,
  TimeRangePreset,
  PartnerDashboards,
  RoleKpis,
  rangeToDateStrings,
} from "@/lib/types";
import { buildDashboardsForRange } from "@/lib/data";

// ─── Live analytics response shape ───────────────────────────────────────────

export interface PartnerAnalyticsData {
  period: { from: string; to: string };
  participantCount: number;
  suppressed: boolean;
  metrics: {
    checkIns: number | null;
    avgScore: null;
    adherence: number | null;
    engagement: number | null;
  };
}

// ─── Context shape ────────────────────────────────────────────────────────────

interface TimeRangeContextValue {
  range: TimeRange;
  setPreset: (preset: TimeRangePreset) => void;
  setCustomRange: (from: string, to: string) => void;
  dashboards: PartnerDashboards;
  kpis: RoleKpis;
  analytics: PartnerAnalyticsData | null;
  analyticsLoading: boolean;
  analyticsError: boolean;
}

const TimeRangeContext = createContext<TimeRangeContextValue | null>(null);

// ─── sessionStorage persistence ───────────────────────────────────────────────

const SESSION_KEY = "foodloop-partner-time-range";

function loadSavedRange(): TimeRange {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return { preset: "90d" };
    const parsed = JSON.parse(raw) as TimeRange;
    if (["7d", "30d", "90d", "custom"].includes(parsed.preset)) return parsed;
  } catch {
    // ignore
  }
  return { preset: "90d" };
}

function saveRange(range: TimeRange): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(range));
  } catch {
    // ignore – private-browsing, storage full, etc.
  }
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function TimeRangeProvider({ children }: { children: React.ReactNode }) {
  const [range, setRangeState] = useState<TimeRange>(() => loadSavedRange());

  const setRange = (newRange: TimeRange) => {
    setRangeState(newRange);
    saveRange(newRange);
  };

  const { dashboards, kpis } = useMemo(() => buildDashboardsForRange(range), [range]);

  const setPreset = (preset: TimeRangePreset) => {
    setRange(
      preset === "custom"
        ? { preset, customFrom: undefined, customTo: undefined }
        : { preset },
    );
  };

  const setCustomRange = (from: string, to: string) => {
    setRange({ preset: "custom", customFrom: from, customTo: to });
  };

  // ─── Live analytics fetch ──────────────────────────────────────────────────
  // Only fire when a custom range has both dates, or for any preset.
  const { from: dateFrom, to: dateTo } = rangeToDateStrings(range);
  const rangeReady =
    range.preset !== "custom" || (!!range.customFrom && !!range.customTo);

  const {
    data: analyticsData,
    isLoading: analyticsLoading,
    isError: analyticsError,
  } = useQuery<PartnerAnalyticsData>({
    queryKey: ["partner-analytics", dateFrom, dateTo],
    queryFn: async () => {
      const res = await fetch(
        `/api/partner/analytics?from=${dateFrom}&to=${dateTo}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PartnerAnalyticsData>;
    },
    enabled: rangeReady,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <TimeRangeContext.Provider
      value={{
        range,
        setPreset,
        setCustomRange,
        dashboards,
        kpis,
        analytics: analyticsData ?? null,
        analyticsLoading,
        analyticsError,
      }}
    >
      {children}
    </TimeRangeContext.Provider>
  );
}

export function useTimeRange(): TimeRangeContextValue {
  const ctx = useContext(TimeRangeContext);
  if (!ctx) throw new Error("useTimeRange must be used inside TimeRangeProvider");
  return ctx;
}
