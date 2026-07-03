import { useEffect, useState } from "react";

import type { PillarKey } from "@/lib/types";
import { useStableGetToken } from "@/hooks/useStableGetToken";

const API_BASE = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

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
  const getToken = useStableGetToken();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken().catch(() => null);
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const r = await fetch(`${API_BASE}/api/community/weekly-pulse`, { headers });
        if (!r.ok) return;
        const json: unknown = await r.json();
        if (
          !cancelled &&
          json !== null &&
          typeof json === "object" &&
          "pillars" in json &&
          Array.isArray((json as { pillars: unknown }).pillars) &&
          (json as { pillars: unknown[] }).pillars.length > 0
        ) {
          setData(json as WeeklyPulse);
        }
      } catch {
        // keep seeded fallback
      }
    })();
    return () => { cancelled = true; };
  }, [getToken]);

  return data;
}
