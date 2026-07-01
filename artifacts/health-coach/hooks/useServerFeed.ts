/**
 * useServerFeed — fetches community feed from /api/community/feed.
 *
 * Returns server posts when authenticated and online.
 * Falls back to null (caller uses demo posts) when offline / demo / unauthenticated.
 */

import { useAuth } from "@clerk/expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCommunityFeed, type ServerPost } from "@/lib/communityClient";

export type FeedTab = "foryou" | "following";

export interface UseServerFeedResult {
  serverPosts: ServerPost[] | null;
  isLoading: boolean;
  refresh: () => void;
  fetchNextPage: () => void;
  hasMore: boolean;
}

export function useServerFeed(tab: FeedTab): UseServerFeedResult {
  const { isSignedIn, getToken } = useAuth();
  const [posts, setPosts] = useState<ServerPost[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const fetchingRef = useRef(false);

  const load = useCallback(
    async (reset: boolean) => {
      if (!isSignedIn || fetchingRef.current) return;
      fetchingRef.current = true;
      setIsLoading(true);

      try {
        let token: string | null = null;
        try {
          token = await getToken();
        } catch {
          return;
        }
        if (!token) return;

        const currentCursor = reset ? undefined : (cursor ?? undefined);
        const page = await fetchCommunityFeed(token, tab, currentCursor, 20);
        if (!page) return;

        setPosts((prev) =>
          reset ? page.posts : [...(prev ?? []), ...page.posts],
        );
        setCursor(page.nextCursor);
        setHasMore(page.nextCursor !== null);
      } finally {
        fetchingRef.current = false;
        setIsLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSignedIn, tab, cursor],
  );

  // Load on mount and when tab changes
  useEffect(() => {
    setPosts(null);
    setCursor(null);
    setHasMore(false);
    void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, tab]);

  const refresh = useCallback(() => {
    setPosts(null);
    setCursor(null);
    setHasMore(false);
    void load(true);
  }, [load]);

  const fetchNextPage = useCallback(() => {
    if (hasMore && !fetchingRef.current) {
      void load(false);
    }
  }, [hasMore, load]);

  return { serverPosts: posts, isLoading, refresh, fetchNextPage, hasMore };
}
