import type { CommunityPostItem } from "@workspace/api-client-react";

/** Relative German timestamp: "gerade eben", "vor 5 Min", "vor 3 Std", "vor 2 T". */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `vor ${hrs} Std`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `vor ${days} T`;
  return new Date(then).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

export const PILLAR_LABEL: Record<string, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

export const PILLAR_ICON: Record<string, string> = {
  recover: "moon",
  move: "zap",
  fuel: "coffee",
  mind: "cloud",
};

/** Visibility → subtle German hint + Feather icon. */
export function visibilityHint(v: string): { label: string; icon: string } {
  switch (v) {
    case "public":
      return { label: "Öffentlich", icon: "globe" };
    case "followers":
      return { label: "Follower", icon: "users" };
    case "selected_friends":
      return { label: "Ausgewählte Freunde", icon: "user-check" };
    case "private":
      return { label: "Nur ich", icon: "lock" };
    case "friends":
    default:
      return { label: "Freunde", icon: "user" };
  }
}

export interface DisplayStat {
  icon: string;
  label: string;
  value: string;
}

/** Coerce a server post's loosely-typed stats into renderable rows. */
export function mapPostStats(stats: CommunityPostItem["stats"]): DisplayStat[] {
  if (!Array.isArray(stats)) return [];
  return stats
    .map((s) => {
      const rec = s as Record<string, unknown>;
      const label = typeof rec.label === "string" ? rec.label : "";
      const rawValue = rec.value;
      const value =
        typeof rawValue === "string" || typeof rawValue === "number"
          ? String(rawValue)
          : "";
      const icon = typeof rec.icon === "string" ? rec.icon : "activity";
      return { icon, label, value };
    })
    .filter((s) => s.label !== "" || s.value !== "");
}
