import { useCallback, useState } from "react";
import type { ConnectComment, ConnectPost } from "@/lib/types";

export interface ConnectStoreState {
  likedPosts: Set<string>;
  savedPosts: Set<string>;
  followedUsers: Set<string>;
  hiddenPosts: Set<string>;
  comments: Record<string, ConnectComment[]>;
  joinedClubs: Set<string>;
  joinedEvents: Set<string>;
  userPosts: ConnectPost[];
}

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

// demo default follows and joined clubs
const DEFAULT_FOLLOWING = new Set(["cp-lena", "cp-tobias", "cp-mira"]);
const DEFAULT_CLUBS = new Set(["club-runclub-munich", "club-mindful"]);

export function useConnectStore(): ConnectStore {
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [savedPosts, setSavedPosts] = useState<Set<string>>(new Set());
  const [followedUsers, setFollowedUsers] = useState<Set<string>>(DEFAULT_FOLLOWING);
  const [hiddenPosts, setHiddenPosts] = useState<Set<string>>(new Set());
  const [comments, setComments] = useState<Record<string, ConnectComment[]>>({});
  const [joinedClubs, setJoinedClubs] = useState<Set<string>>(DEFAULT_CLUBS);
  const [joinedEvents, setJoinedEvents] = useState<Set<string>>(new Set(["ev-yoga-workshop"]));
  const [userPosts, setUserPosts] = useState<ConnectPost[]>([]);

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
