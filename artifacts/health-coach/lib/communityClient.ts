/**
 * Community API client for the FoodLoop app.
 *
 * Plain fetch (no SDK, no React Query) so it can be called from hooks and
 * non-hook contexts. All errors are caught and surfaced as null/false returns
 * so the app degrades gracefully when offline or unauthenticated.
 */

export interface ServerPost {
  id: string;
  userId: string;
  type: string;
  caption: string;
  stats: unknown[];
  privacy: string;
  pillar: string;
  authorName: string;
  authorUsername: string;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  viewerLiked: boolean;
}

export interface FeedPage {
  posts: ServerPost[];
  nextCursor: string | null;
}

function apiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}/api/community`;
  return "/api/community";
}

async function authHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

/** Fetch a page of community feed posts. Returns null on error. */
export async function fetchCommunityFeed(
  token: string,
  tab: "foryou" | "following",
  cursor?: string,
  limit = 20,
): Promise<FeedPage | null> {
  try {
    const params = new URLSearchParams({ tab, limit: String(limit) });
    if (cursor) params.set("cursor", cursor);
    const res = await fetch(`${apiBase()}/feed?${params.toString()}`, {
      headers: await authHeaders(token),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as FeedPage;
  } catch {
    return null;
  }
}

/** Create a new post. Returns the created post or null. */
export async function createCommunityPost(
  token: string,
  body: {
    type: string;
    caption: string;
    stats: unknown[];
    privacy: string;
    pillar: string;
    authorName: string;
    authorUsername: string;
  },
): Promise<ServerPost | null> {
  try {
    const res = await fetch(`${apiBase()}/posts`, {
      method: "POST",
      headers: await authHeaders(token),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerPost;
  } catch {
    return null;
  }
}

/** Delete own post. Returns true on success. */
export async function deleteCommunityPost(
  token: string,
  postId: string,
): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase()}/posts/${postId}`, {
      method: "DELETE",
      headers: await authHeaders(token),
      signal: AbortSignal.timeout(15_000),
    });
    return res.status === 204;
  } catch {
    return false;
  }
}

/** Toggle a reaction (like) on a post. Returns updated counts or null. */
export async function toggleCommunityReaction(
  token: string,
  postId: string,
  type = "like",
): Promise<{ liked: boolean; likeCount: number } | null> {
  try {
    const res = await fetch(`${apiBase()}/posts/${postId}/reactions`, {
      method: "POST",
      headers: await authHeaders(token),
      body: JSON.stringify({ type }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as { liked: boolean; likeCount: number };
  } catch {
    return null;
  }
}

/** Add a comment to a post. Returns the created comment or null. */
export async function addCommunityComment(
  token: string,
  postId: string,
  content: string,
): Promise<{ id: string; authorName: string; content: string; createdAt: string } | null> {
  try {
    const res = await fetch(`${apiBase()}/posts/${postId}/comments`, {
      method: "POST",
      headers: await authHeaders(token),
      body: JSON.stringify({ content }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      id: string;
      authorName: string;
      content: string;
      createdAt: string;
    };
  } catch {
    return null;
  }
}

/** Follow a user. Returns true on success. */
export async function followUser(token: string, userId: string): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase()}/follows/${userId}`, {
      method: "POST",
      headers: await authHeaders(token),
      signal: AbortSignal.timeout(15_000),
    });
    return res.status === 204;
  } catch {
    return false;
  }
}

/** Unfollow a user. Returns true on success. */
export async function unfollowUser(token: string, userId: string): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase()}/follows/${userId}`, {
      method: "DELETE",
      headers: await authHeaders(token),
      signal: AbortSignal.timeout(15_000),
    });
    return res.status === 204;
  } catch {
    return false;
  }
}

/** Report a post. Returns true on success. */
export async function reportCommunityPost(
  token: string,
  postId: string,
  reason = "inappropriate",
): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase()}/posts/${postId}/report`, {
      method: "POST",
      headers: await authHeaders(token),
      body: JSON.stringify({ reason }),
      signal: AbortSignal.timeout(15_000),
    });
    return res.status === 204;
  } catch {
    return false;
  }
}
