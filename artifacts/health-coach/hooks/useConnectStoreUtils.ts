import type { ConnectComment, ConnectPost } from "../lib/types";

export interface ConnectStoreState {
  likedPosts: Set<string>;
  savedPosts: Set<string>;
  followedUsers: Set<string>;
  hiddenPosts: Set<string>;
  comments: Record<string, ConnectComment[]>;
  joinedClubs: Set<string>;
  joinedEvents: Set<string>;
  savedEvents: Set<string>;
  userPosts: ConnectPost[];
}

export interface Persisted {
  likedPosts: string[];
  savedPosts: string[];
  followedUsers: string[];
  hiddenPosts: string[];
  comments: Record<string, ConnectComment[]>;
  joinedClubs: string[];
  joinedEvents: string[];
  savedEvents: string[];
  userPosts: ConnectPost[];
}

export const DEFAULT_FOLLOWING = ["cp-lena", "cp-tobias", "cp-mira"];
export const DEFAULT_CLUBS = ["club-runclub-munich", "club-mindful"];
export const DEFAULT_EVENTS = ["ev-yoga-workshop"];

export function makeDefaultState(): ConnectStoreState {
  return {
    likedPosts: new Set<string>(),
    savedPosts: new Set<string>(),
    followedUsers: new Set<string>(DEFAULT_FOLLOWING),
    hiddenPosts: new Set<string>(),
    comments: {},
    joinedClubs: new Set<string>(DEFAULT_CLUBS),
    joinedEvents: new Set<string>(DEFAULT_EVENTS),
    savedEvents: new Set<string>(),
    userPosts: [],
  };
}

export function serializeState(state: ConnectStoreState): Persisted {
  return {
    likedPosts: Array.from(state.likedPosts),
    savedPosts: Array.from(state.savedPosts),
    followedUsers: Array.from(state.followedUsers),
    hiddenPosts: Array.from(state.hiddenPosts),
    comments: state.comments,
    joinedClubs: Array.from(state.joinedClubs),
    joinedEvents: Array.from(state.joinedEvents),
    savedEvents: Array.from(state.savedEvents),
    userPosts: state.userPosts,
  };
}

export function deserializeInto(
  raw: string,
  defaults: ConnectStoreState,
): ConnectStoreState {
  let p: Partial<Persisted>;
  try {
    p = JSON.parse(raw) as Partial<Persisted>;
  } catch {
    return { ...defaults };
  }

  if (p === null || typeof p !== "object" || Array.isArray(p)) {
    return { ...defaults };
  }

  return {
    likedPosts: Array.isArray(p.likedPosts)
      ? new Set(p.likedPosts.filter((x) => typeof x === "string"))
      : new Set(defaults.likedPosts),
    savedPosts: Array.isArray(p.savedPosts)
      ? new Set(p.savedPosts.filter((x) => typeof x === "string"))
      : new Set(defaults.savedPosts),
    followedUsers: Array.isArray(p.followedUsers)
      ? new Set(p.followedUsers.filter((x) => typeof x === "string"))
      : new Set(defaults.followedUsers),
    hiddenPosts: Array.isArray(p.hiddenPosts)
      ? new Set(p.hiddenPosts.filter((x) => typeof x === "string"))
      : new Set(defaults.hiddenPosts),
    comments:
      p.comments !== null &&
      typeof p.comments === "object" &&
      !Array.isArray(p.comments)
        ? (p.comments as Record<string, ConnectComment[]>)
        : defaults.comments,
    joinedClubs: Array.isArray(p.joinedClubs)
      ? new Set(p.joinedClubs.filter((x) => typeof x === "string"))
      : new Set(defaults.joinedClubs),
    joinedEvents: Array.isArray(p.joinedEvents)
      ? new Set(p.joinedEvents.filter((x) => typeof x === "string"))
      : new Set(defaults.joinedEvents),
    savedEvents: Array.isArray(p.savedEvents)
      ? new Set(p.savedEvents.filter((x) => typeof x === "string"))
      : new Set(defaults.savedEvents),
    userPosts: Array.isArray(p.userPosts) ? p.userPosts : defaults.userPosts,
  };
}
