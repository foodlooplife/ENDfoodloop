import type { ConnectStory } from "./types";

/**
 * Returns true when a story should be displayed as "seen" — either it was
 * pre-marked in the data or the user viewed it in the current session.
 */
export function isStorySeen(
  story: ConnectStory,
  seenIds: ReadonlySet<string>,
): boolean {
  return story.seen || seenIds.has(story.id);
}

/**
 * Returns the expo-router path for a Connect partner's profile screen.
 * This is the single source of truth for the navigation target so that
 * both the row tap and the in-viewer author tap always produce the same path.
 */
export function connectProfilePath(authorId: string): string {
  return `/connect-profile/${authorId}`;
}

/**
 * Resolves what tapping a story bubble should do.
 * - Unseen  → open the StoryViewer
 * - Seen    → navigate directly to the author's profile
 */
export function storyTapAction(
  story: ConnectStory,
  seenIds: ReadonlySet<string>,
): "open-viewer" | "navigate-to-profile" {
  return isStorySeen(story, seenIds) ? "navigate-to-profile" : "open-viewer";
}

/**
 * Returns a new seenIds set that includes `storyId`.
 * Pure — does not mutate the original set.
 */
export function markStoryAsSeen(
  seenIds: ReadonlySet<string>,
  storyId: string,
): Set<string> {
  return new Set([...seenIds, storyId]);
}

// ---------------------------------------------------------------------------
// Close+navigate state machine (pure, cross-platform testable)
// ---------------------------------------------------------------------------

/** Opaque pending navigation intent; null means "just close, no push". */
export type PendingNav = { readonly authorId: string } | null;

/**
 * Produces the navigation intent that should be queued when the viewer is
 * told to close.
 *
 * - If `authorId` is provided the viewer was closed via the author-row tap:
 *   the intent is to navigate to that author's profile after the modal
 *   animation completes.
 * - Otherwise the viewer was closed via the X button or last-slide-next: no
 *   navigation follows the close.
 * - An existing intent already in flight is replaced if a new one arrives.
 */
export function makeCloseIntent(
  authorId: string | undefined,
): PendingNav {
  return authorId ? { authorId } : null;
}

/**
 * Resolves a pending nav intent to a push path + cleared intent.
 * Returns null when there is nothing to push.
 */
export function resolvePendingNav(
  pending: PendingNav,
): { path: string; cleared: null } | null {
  if (!pending) return null;
  return { path: connectProfilePath(pending.authorId), cleared: null };
}
