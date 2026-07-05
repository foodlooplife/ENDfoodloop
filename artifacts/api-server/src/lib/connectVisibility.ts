/**
 * Connect (task #1086) hard-rule: post visibility clamp.
 *
 * "public" and "followers" visibility may ONLY ever be persisted for an
 * author whose `users.isVerified === true` AND `users.publicPostingEnabled
 * === true`. Every other combination — including any client-sent value for
 * an unverified author, or a verified author who hasn't opted in — is
 * silently clamped down to "friends" at write time. This must be enforced
 * here (server-side, pure, unit-testable) and never solely relied upon in
 * the client.
 *
 * Kept as a small pure function (no DB access) so the rule can be exercised
 * exhaustively in tests without spinning up the database.
 */

export const CONNECT_POST_VISIBILITIES = [
  "public",
  "followers",
  "friends",
  "selected_friends",
  "private",
] as const;

export type ConnectPostVisibility = (typeof CONNECT_POST_VISIBILITIES)[number];

const PUBLIC_GATED_VISIBILITIES = new Set<string>(["public", "followers"]);

export interface ConnectAuthorGate {
  isVerified: boolean;
  publicPostingEnabled: boolean;
}

/**
 * Resolve the visibility value that is actually safe to persist for a post,
 * given the untrusted requested value and the author's server-known gate
 * flags. Never throws — always returns a valid ConnectPostVisibility.
 */
export function resolveConnectPostVisibility(
  requested: unknown,
  author: ConnectAuthorGate,
): ConnectPostVisibility {
  const candidate =
    typeof requested === "string" &&
    (CONNECT_POST_VISIBILITIES as readonly string[]).includes(requested)
      ? (requested as ConnectPostVisibility)
      : "friends";

  if (PUBLIC_GATED_VISIBILITIES.has(candidate)) {
    const authorAllowed = author.isVerified === true && author.publicPostingEnabled === true;
    if (!authorAllowed) {
      return "friends";
    }
  }

  return candidate;
}

export type ConnectFriendshipViewerStatus =
  | "none"
  | "pending_outgoing"
  | "pending_incoming"
  | "friends"
  | "blocked";

/**
 * Can `viewerId` see a post with the given visibility/author, given the
 * viewer's friendship status with the author and whether either side has
 * blocked the other? Pure — the caller resolves friendship/block/audience
 * facts from the DB and passes them in.
 */
export function canViewConnectPost(params: {
  visibility: ConnectPostVisibility;
  authorId: string;
  viewerId: string;
  isBlocked: boolean;
  isFriend: boolean;
  isFollower: boolean;
  isInSelectedAudience: boolean;
}): boolean {
  const { visibility, authorId, viewerId, isBlocked, isFriend, isFollower, isInSelectedAudience } =
    params;

  if (isBlocked) return false;
  if (authorId === viewerId) return true;

  switch (visibility) {
    case "public":
      return true;
    case "followers":
      return isFollower || isFriend;
    case "friends":
      return isFriend;
    case "selected_friends":
      return isFriend && isInSelectedAudience;
    case "private":
      return false;
    default:
      return false;
  }
}
