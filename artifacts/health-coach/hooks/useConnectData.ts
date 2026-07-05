import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  getGetCommunityFeedQueryKey,
  getGetConnectVerificationStatusQueryKey,
  getListConnectChallengesQueryKey,
  getListConnectFriendRequestsQueryKey,
  getListConnectFriendsQueryKey,
  getListConnectStoriesQueryKey,
  getListSavedConnectPostsQueryKey,
} from "@workspace/api-client-react";

/**
 * Central cache-invalidation helpers for the Connect layer. Every mutation
 * (friend request, post create, reaction, save, story, verification) routes
 * its `onSuccess` through one of these so the relevant queries refetch and the
 * UI stays authoritative against the server.
 */
export function useConnectInvalidate() {
  const qc = useQueryClient();

  const invalidate = useCallback(
    (key: readonly unknown[]) => {
      // Match on the base URL segment so paginated / param variants all refetch.
      const base = key[0];
      void qc.invalidateQueries({
        predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === base,
      });
    },
    [qc],
  );

  return {
    invalidateFeed: useCallback(
      () => invalidate(getGetCommunityFeedQueryKey()),
      [invalidate],
    ),
    invalidateFriends: useCallback(() => {
      invalidate(getListConnectFriendsQueryKey());
      invalidate(getListConnectFriendRequestsQueryKey());
    }, [invalidate]),
    invalidateSaved: useCallback(
      () => invalidate(getListSavedConnectPostsQueryKey()),
      [invalidate],
    ),
    invalidateStories: useCallback(
      () => invalidate(getListConnectStoriesQueryKey()),
      [invalidate],
    ),
    invalidateChallenges: useCallback(
      () => invalidate(getListConnectChallengesQueryKey()),
      [invalidate],
    ),
    invalidateVerification: useCallback(
      () => invalidate(getGetConnectVerificationStatusQueryKey()),
      [invalidate],
    ),
  };
}
