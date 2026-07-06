import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@clerk/expo";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectComment, ConnectPost } from "@/lib/types";
import {
  deserializeInto,
  makeDefaultState,
  serializeState,
  type ConnectStoreState,
} from "./useConnectStoreUtils";
import {
  toggleCommunityReaction,
  followUser,
  unfollowUser,
  reportCommunityPost,
  createCommunityPost,
} from "@/lib/communityClient";

export type { ConnectStoreState, Persisted } from "./useConnectStoreUtils";
export { DEFAULT_CLUBS, DEFAULT_EVENTS, DEFAULT_FOLLOWING } from "./useConnectStoreUtils";

export interface ConnectStoreActions {
  toggleLike: (postId: string) => void;
  toggleSave: (postId: string) => void;
  toggleFollow: (userId: string) => void;
  hidePost: (postId: string) => void;
  addComment: (postId: string, text: string, authorName: string) => void;
  toggleClub: (clubId: string) => void;
  toggleEvent: (eventId: string) => void;
  toggleSaveEvent: (eventId: string) => void;
  addUserPost: (post: ConnectPost) => void;
  /** Create a post on the server (optimistic + server sync). Returns the created post or null. */
  createPost: (
    body: {
      type: string;
      caption: string;
      stats: unknown[];
      privacy: string;
      pillar: string;
      authorName: string;
      authorUsername: string;
    },
    optimisticPost: ConnectPost,
  ) => Promise<ConnectPost | null>;
  isLiked: (postId: string) => boolean;
  isSaved: (postId: string) => boolean;
  isFollowing: (userId: string) => boolean;
  isHidden: (postId: string) => boolean;
  isClubJoined: (clubId: string) => boolean;
  isEventJoined: (eventId: string) => boolean;
  isEventSaved: (eventId: string) => boolean;
  getComments: (postId: string) => ConnectComment[];
}

export type ConnectStore = ConnectStoreState & ConnectStoreActions;

const STORAGE_KEY = "foodloop_connect_v1";

export function useConnectStore(): ConnectStore {
  const { getToken, isSignedIn } = useAuth();
  const defaults = makeDefaultState();
  const [likedPosts, setLikedPosts] = useState<Set<string>>(defaults.likedPosts);
  const [savedPosts, setSavedPosts] = useState<Set<string>>(defaults.savedPosts);
  const [followedUsers, setFollowedUsers] = useState<Set<string>>(defaults.followedUsers);
  const [hiddenPosts, setHiddenPosts] = useState<Set<string>>(defaults.hiddenPosts);
  const [comments, setComments] = useState<Record<string, ConnectComment[]>>(defaults.comments);
  const [joinedClubs, setJoinedClubs] = useState<Set<string>>(defaults.joinedClubs);
  const [joinedEvents, setJoinedEvents] = useState<Set<string>>(defaults.joinedEvents);
  const [savedEvents, setSavedEvents] = useState<Set<string>>(defaults.savedEvents);
  const [userPosts, setUserPosts] = useState<ConnectPost[]>(defaults.userPosts);

  const hydrated = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const state = deserializeInto(raw, makeDefaultState());
        setLikedPosts(state.likedPosts);
        setSavedPosts(state.savedPosts);
        setFollowedUsers(state.followedUsers);
        setHiddenPosts(state.hiddenPosts);
        setComments(state.comments);
        setJoinedClubs(state.joinedClubs);
        setJoinedEvents(state.joinedEvents);
        setSavedEvents(state.savedEvents);
        setUserPosts(state.userPosts);
      })
      .finally(() => {
        hydrated.current = true;
      });
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    const data = serializeState({
      likedPosts,
      savedPosts,
      followedUsers,
      hiddenPosts,
      comments,
      joinedClubs,
      joinedEvents,
      savedEvents,
      userPosts,
    });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [likedPosts, savedPosts, followedUsers, hiddenPosts, comments, joinedClubs, joinedEvents, savedEvents, userPosts]);

  // ── Helpers ────────────────────────────────────────────────────────────────

  async function getAuthToken(): Promise<string | null> {
    if (!isSignedIn) return null;
    try {
      return await getToken();
    } catch {
      return null;
    }
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  /** Like/unlike — optimistic + server sync with rollback. */
  const toggleLike = useCallback((postId: string) => {
    setLikedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });

    // Fire-and-forget server sync; rollback on failure
    void (async () => {
      const token = await getAuthToken();
      if (!token) return;
      const result = await toggleCommunityReaction(token, postId, "like");
      if (!result) {
        // Rollback
        setLikedPosts((prev) => {
          const next = new Set(prev);
          if (next.has(postId)) next.delete(postId);
          else next.add(postId);
          return next;
        });
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

  const toggleSave = useCallback((postId: string) => {
    setSavedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  }, []);

  /** Follow/unfollow — optimistic + server sync with rollback. */
  const toggleFollow = useCallback((userId: string) => {
    let wasFollowing = false;
    setFollowedUsers((prev) => {
      wasFollowing = prev.has(userId);
      const next = new Set(prev);
      if (wasFollowing) next.delete(userId);
      else next.add(userId);
      return next;
    });

    void (async () => {
      const token = await getAuthToken();
      if (!token) return;
      const success = wasFollowing
        ? await unfollowUser(token, userId)
        : await followUser(token, userId);

      if (!success) {
        // Rollback
        setFollowedUsers((prev) => {
          const next = new Set(prev);
          if (wasFollowing) next.add(userId);
          else next.delete(userId);
          return next;
        });
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

  /** Hide/report a post — optimistic hide + server report. */
  const hidePost = useCallback((postId: string) => {
    setHiddenPosts((prev) => new Set([...prev, postId]));

    void (async () => {
      const token = await getAuthToken();
      if (!token) return;
      await reportCommunityPost(token, postId, "inappropriate");
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

  const addComment = useCallback((postId: string, text: string, authorName: string) => {
    const newComment: ConnectComment = {
      id: `comment-${Date.now()}`,
      authorName,
      initial: authorName.charAt(0).toUpperCase(),
      text,
      timeAgo: "gerade eben",
    };
    setComments((prev) => ({
      ...prev,
      [postId]: [...(prev[postId] ?? []), newComment],
    }));
  }, []);

  const toggleClub = useCallback((clubId: string) => {
    setJoinedClubs((prev) => {
      const next = new Set(prev);
      if (next.has(clubId)) next.delete(clubId);
      else next.add(clubId);
      return next;
    });
  }, []);

  const toggleEvent = useCallback((eventId: string) => {
    setJoinedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  }, []);

  const toggleSaveEvent = useCallback((eventId: string) => {
    setSavedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  }, []);

  /** Legacy: add a locally-created post directly (demo/offline mode). */
  const addUserPost = useCallback((post: ConnectPost) => {
    setUserPosts((prev) => [post, ...prev]);
  }, []);

  /**
   * Create a post with optimistic local state + server sync.
   * On success: replaces the optimistic post with the server-assigned id.
   * On failure: removes the optimistic post and returns null.
   */
  const createPost = useCallback(
    async (
      body: {
        type: string;
        caption: string;
        stats: unknown[];
        privacy: string;
        pillar: string;
        authorName: string;
        authorUsername: string;
      },
      optimisticPost: ConnectPost,
    ): Promise<ConnectPost | null> => {
      // Optimistic insert
      setUserPosts((prev) => [optimisticPost, ...prev]);

      const token = await getAuthToken();
      if (!token) return optimisticPost; // offline/demo — keep local

      const serverPost = await createCommunityPost(token, body);
      if (!serverPost) {
        // Remove optimistic entry on failure
        setUserPosts((prev) => prev.filter((p) => p.id !== optimisticPost.id));
        return null;
      }

      // Replace optimistic post with server-issued id so reactions/comments target the real id
      const merged: ConnectPost = {
        ...optimisticPost,
        id: serverPost.id,
      };
      setUserPosts((prev) =>
        prev.map((p) => (p.id === optimisticPost.id ? merged : p)),
      );
      return merged;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSignedIn],
  );

  return {
    likedPosts,
    savedPosts,
    followedUsers,
    hiddenPosts,
    comments,
    joinedClubs,
    joinedEvents,
    savedEvents,
    userPosts,
    toggleLike,
    toggleSave,
    toggleFollow,
    hidePost,
    addComment,
    toggleClub,
    toggleEvent,
    toggleSaveEvent,
    addUserPost,
    createPost,
    isLiked: (id) => likedPosts.has(id),
    isSaved: (id) => savedPosts.has(id),
    isFollowing: (id) => followedUsers.has(id),
    isHidden: (id) => hiddenPosts.has(id),
    isClubJoined: (id) => joinedClubs.has(id),
    isEventJoined: (id) => joinedEvents.has(id),
    isEventSaved: (id) => savedEvents.has(id),
    getComments: (id) => comments[id] ?? [],
  };
}
