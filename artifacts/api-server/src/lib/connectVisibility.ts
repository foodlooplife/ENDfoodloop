/**
 * Connect hard-rule: post visibility.
 *
 * "public" and "followers" visibility may ONLY ever be persisted for an
 * author whose `users.isVerified === true` AND `users.publicPostingEnabled
 * === true`. Any attempt by an unauthorized author to explicitly request
 * "public" or "followers" is a REJECTED request (HTTP 403) — the server
 * never silently downgrades an explicit unauthorized request to a
 * different visibility, since that would hide a permission failure from
 * the caller. Omitting `visibility` (or sending an unrecognized value)
 * still defaults to "friends", which is not gated.
 *
 * Kept as small pure functions (no DB access) so the rule can be exercised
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

/** Was a recognized, explicit visibility value sent (vs. omitted/invalid)? */
export function isExplicitConnectPostVisibility(requested: unknown): requested is ConnectPostVisibility {
  return (
    typeof requested === "string" &&
    (CONNECT_POST_VISIBILITIES as readonly string[]).includes(requested)
  );
}

/**
 * Resolve the visibility value to use for an omitted/unrecognized request.
 * Always "friends" — the safe, non-gated default. Callers must check
 * `isExplicitConnectPostVisibility` + `isPublicGatedVisibility` +
 * `canAuthorUsePublicVisibility` themselves for explicit requests so an
 * unauthorized explicit request can be rejected (403) instead of silently
 * downgraded.
 */
export function defaultConnectPostVisibility(): ConnectPostVisibility {
  return "friends";
}

export function isPublicGatedVisibility(visibility: ConnectPostVisibility): boolean {
  return PUBLIC_GATED_VISIBILITIES.has(visibility);
}

/** The hard rule: both flags — verification alone is never sufficient. */
export function canAuthorUsePublicVisibility(author: ConnectAuthorGate): boolean {
  return author.isVerified === true && author.publicPostingEnabled === true;
}

/**
 * Decide what to do with a post-creation request's requested visibility.
 * Returns either `{ ok: true, visibility }` (safe to persist) or
 * `{ ok: false }` when an explicit public/followers request must be
 * rejected (403) because the author is not authorized.
 */
export function evaluateConnectPostVisibilityRequest(
  requested: unknown,
  author: ConnectAuthorGate,
): { ok: true; visibility: ConnectPostVisibility } | { ok: false } {
  if (!isExplicitConnectPostVisibility(requested)) {
    return { ok: true, visibility: defaultConnectPostVisibility() };
  }

  if (isPublicGatedVisibility(requested) && !canAuthorUsePublicVisibility(author)) {
    return { ok: false };
  }

  return { ok: true, visibility: requested };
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
