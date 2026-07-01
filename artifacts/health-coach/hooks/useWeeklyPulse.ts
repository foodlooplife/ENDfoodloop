import { useEffect, useState } from "react";

import type { PillarKey } from "@/lib/types";

export type PulseEntry = {
  pillar: PillarKey;
  count: number;
  pct: number;
};

export type WeeklyPulse = {
  pillars: PulseEntry[];
  weekKey: string;
};

// Seeded fallback so the section is always populated even without a server.
function seededFallback(): WeeklyPulse {
  const now = new Date();
  const dow = now.getDay() || 7;
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - dow + 1);
  const weekKey = weekStart.toISOString().slice(0, 10);

  const seed = weekStart.getTime();
  let h = seed ^ 2166136261;
  const rng = () => {
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
  };

  const raw: Record<PillarKey, number> = {
    move: Math.round(28 + rng() * 40),
    recover: Math.round(18 + rng() * 28),
    fuel: Math.round(14 + rng() * 22),
    mind: Math.round(10 + rng() * 18),
  };
  const max = Math.max(...Object.values(raw));
  const pillars = (["move", "recover", "fuel", "mind"] as PillarKey[]).map(
    (p) => ({ pillar: p, count: raw[p], pct: Math.round((raw[p] / max) * 100) }),
  );
  return { pillars, weekKey };
}

export function useWeeklyPulse(): WeeklyPulse {
  const [data, setData] = useState<WeeklyPulse>(seededFallback);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/community/weekly-pulse")
      .then((r) => r.ok ? r.json() : null)
      .then((json) => {
        if (cancelled || !json?.pillars?.length) return;
        setData(json as WeeklyPulse);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return data;
}
