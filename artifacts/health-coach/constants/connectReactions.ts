import type { Feather } from "@expo/vector-icons";

/**
 * FoodLoop Connect reactions — the monochrome, health-positive reaction set
 * that replaces a generic "like". Every reaction funnels through the backend
 * reaction toggle (`useToggleCommunityReaction`) with its `id` as the `type`
 * string; the aggregate `likeCount`/`viewerLiked` fields drive the UI state.
 *
 * Strictly monochrome — meaning is carried by icon + label, never by hue.
 */
export type ConnectReactionId =
  | "strong"
  | "inspiring"
  | "lets_go"
  | "helpful"
  | "proud"
  | "support";

export interface ConnectReaction {
  id: ConnectReactionId;
  label: string;
  icon: React.ComponentProps<typeof Feather>["name"];
}

export const CONNECT_REACTIONS: ConnectReaction[] = [
  { id: "strong", label: "Stark", icon: "zap" },
  { id: "inspiring", label: "Inspirierend", icon: "star" },
  { id: "lets_go", label: "Los geht's", icon: "trending-up" },
  { id: "helpful", label: "Hilfreich", icon: "compass" },
  { id: "proud", label: "Stolz", icon: "award" },
  { id: "support", label: "Support", icon: "heart" },
];

export const DEFAULT_REACTION: ConnectReaction = CONNECT_REACTIONS[0]!;

export function reactionById(id: string | null | undefined): ConnectReaction {
  return CONNECT_REACTIONS.find((r) => r.id === id) ?? DEFAULT_REACTION;
}
