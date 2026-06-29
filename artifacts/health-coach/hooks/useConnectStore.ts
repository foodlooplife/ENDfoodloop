import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectComment, ConnectPost } from "@/lib/types";
import {
  deserializeInto,
  makeDefaultState,
  serializeState,
  type ConnectStoreState,
} from "./useConnectStoreUtils";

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
  addUserPost: (post: ConnectPost) => void;
  isLiked: (postId: string) => boolean;
  isSaved: (postId: string) => boolean;
  isFollowing: (userId: string) => boolean;
  isHidden: (postId: string) => boolean;
  isClubJoined: (clubId: string) => boolean;
  isEventJoined: (eventId: string) => boolean;
  getComments: (postId: string) => ConnectComment[];
}

export type ConnectStore = ConnectStoreState & ConnectStoreActions;

const STORAGE_KEY = "foodloop_connect_v1";

export function useConnectStore(): ConnectStore {
  const defaults = makeDefaultState();
  const [likedPosts, setLikedPosts] = useState<Set<string>>(defaults.likedPosts);
  const [savedPosts, setSavedPosts] = useState<Set<string>>(defaults.savedPosts);
  const [followedUsers, setFollowedUsers] = useState<Set<string>>(defaults.followedUsers);
  const [hiddenPosts, setHiddenPosts] = useState<Set<string>>(defaults.hiddenPosts);
  const [comments, setComments] = useState<Record<string, ConnectComment[]>>(defaults.comments);
  const [joinedClubs, setJoinedClubs] = useState<Set<string>>(defaults.joinedClubs);
  const [joinedEvents, setJoinedEvents] = useState<Set<string>>(defaults.joinedEvents);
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
      userPosts,
    });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [likedPosts, savedPosts, followedUsers, hiddenPosts, comments, joinedClubs, joinedEvents, userPosts]);

  const toggleLike = useCallback((postId: string) => {
    setLikedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  }, []);

  const toggleSave = useCallback((postId: string) => {
    setSavedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  }, []);

  const toggleFollow = useCallback((userId: string) => {
    setFollowedUsers((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }, []);

  const hidePost = useCallback((postId: string) => {
    setHiddenPosts((prev) => new Set([...prev, postId]));
  }, []);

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

  const addUserPost = useCallback((post: ConnectPost) => {
    setUserPosts((prev) => [post, ...prev]);
  }, []);

  return {
    likedPosts,
    savedPosts,
    followedUsers,
    hiddenPosts,
    comments,
    joinedClubs,
    joinedEvents,
    userPosts,
    toggleLike,
    toggleSave,
    toggleFollow,
    hidePost,
    addComment,
    toggleClub,
    toggleEvent,
    addUserPost,
    isLiked: (id) => likedPosts.has(id),
    isSaved: (id) => savedPosts.has(id),
    isFollowing: (id) => followedUsers.has(id),
    isHidden: (id) => hiddenPosts.has(id),
    isClubJoined: (id) => joinedClubs.has(id),
    isEventJoined: (id) => joinedEvents.has(id),
    getComments: (id) => comments[id] ?? [],
  };
}
