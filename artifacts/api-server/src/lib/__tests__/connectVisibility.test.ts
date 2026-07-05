/**
 * Unit tests: Connect post visibility hard rule.
 *
 * "public" / "followers" visibility may ONLY ever be persisted for an author
 * with isVerified===true AND publicPostingEnabled===true. Every other
 * combination is a REJECTED request (the server signals 403 in the route —
 * see connect-post-visibility.test.ts — it never silently downgrades an
 * explicit unauthorized request). Omitted/invalid values still default to
 * "friends". This is the single most important guarantee in the Connect
 * backend — exercised exhaustively here with no DB dependency.
 */

import { describe, it, expect } from "vitest";
import {
  evaluateConnectPostVisibilityRequest,
  canViewConnectPost,
  isPublicGatedVisibility,
  canAuthorUsePublicVisibility,
  isExplicitConnectPostVisibility,
  defaultConnectPostVisibility,
  CONNECT_POST_VISIBILITIES,
  type ConnectAuthorGate,
} from "../connectVisibility";

describe("evaluateConnectPostVisibilityRequest", () => {
  const verifiedAndOptedIn: ConnectAuthorGate = {
    isVerified: true,
    publicPostingEnabled: true,
  };

  it("allows public for a verified + opted-in author", () => {
    expect(evaluateConnectPostVisibilityRequest("public", verifiedAndOptedIn)).toEqual({
      ok: true,
      visibility: "public",
    });
  });

  it("allows followers for a verified + opted-in author", () => {
    expect(evaluateConnectPostVisibilityRequest("followers", verifiedAndOptedIn)).toEqual({
      ok: true,
      visibility: "followers",
    });
  });

  it("rejects public when unverified, even if publicPostingEnabled is true", () => {
    expect(
      evaluateConnectPostVisibilityRequest("public", {
        isVerified: false,
        publicPostingEnabled: true,
      }),
    ).toEqual({ ok: false });
  });

  it("rejects followers when unverified", () => {
    expect(
      evaluateConnectPostVisibilityRequest("followers", {
        isVerified: false,
        publicPostingEnabled: true,
      }),
    ).toEqual({ ok: false });
  });

  it("rejects public when verified but publicPostingEnabled is false", () => {
    expect(
      evaluateConnectPostVisibilityRequest("public", {
        isVerified: true,
        publicPostingEnabled: false,
      }),
    ).toEqual({ ok: false });
  });

  it("rejects followers when verified but publicPostingEnabled is false", () => {
    expect(
      evaluateConnectPostVisibilityRequest("followers", {
        isVerified: true,
        publicPostingEnabled: false,
      }),
    ).toEqual({ ok: false });
  });

  it("rejects public when neither flag is set", () => {
    expect(
      evaluateConnectPostVisibilityRequest("public", {
        isVerified: false,
        publicPostingEnabled: false,
      }),
    ).toEqual({ ok: false });
  });

  it("never gates non-public visibilities on author flags", () => {
    const unauthorizedAuthor: ConnectAuthorGate = {
      isVerified: false,
      publicPostingEnabled: false,
    };
    expect(evaluateConnectPostVisibilityRequest("friends", unauthorizedAuthor)).toEqual({
      ok: true,
      visibility: "friends",
    });
    expect(
      evaluateConnectPostVisibilityRequest("selected_friends", unauthorizedAuthor),
    ).toEqual({ ok: true, visibility: "selected_friends" });
    expect(evaluateConnectPostVisibilityRequest("private", unauthorizedAuthor)).toEqual({
      ok: true,
      visibility: "private",
    });
  });

  it("defaults to friends for missing/invalid/unknown values (not a rejection)", () => {
    expect(evaluateConnectPostVisibilityRequest(undefined, verifiedAndOptedIn)).toEqual({
      ok: true,
      visibility: "friends",
    });
    expect(evaluateConnectPostVisibilityRequest(null, verifiedAndOptedIn)).toEqual({
      ok: true,
      visibility: "friends",
    });
    expect(evaluateConnectPostVisibilityRequest(42, verifiedAndOptedIn)).toEqual({
      ok: true,
      visibility: "friends",
    });
    expect(
      evaluateConnectPostVisibilityRequest("literally_anything_else", verifiedAndOptedIn),
    ).toEqual({ ok: true, visibility: "friends" });
  });

  it("exhaustively rejects every gated visibility for every non-authorized flag combination", () => {
    const flagCombos: ConnectAuthorGate[] = [
      { isVerified: false, publicPostingEnabled: false },
      { isVerified: false, publicPostingEnabled: true },
      { isVerified: true, publicPostingEnabled: false },
    ];
    for (const visibility of ["public", "followers"] as const) {
      for (const gate of flagCombos) {
        expect(evaluateConnectPostVisibilityRequest(visibility, gate)).toEqual({ ok: false });
      }
    }
  });
});

describe("visibility gate helpers", () => {
  it("isPublicGatedVisibility flags only public/followers", () => {
    expect(isPublicGatedVisibility("public")).toBe(true);
    expect(isPublicGatedVisibility("followers")).toBe(true);
    expect(isPublicGatedVisibility("friends")).toBe(false);
    expect(isPublicGatedVisibility("selected_friends")).toBe(false);
    expect(isPublicGatedVisibility("private")).toBe(false);
  });

  it("canAuthorUsePublicVisibility requires both flags", () => {
    expect(canAuthorUsePublicVisibility({ isVerified: true, publicPostingEnabled: true })).toBe(
      true,
    );
    expect(canAuthorUsePublicVisibility({ isVerified: true, publicPostingEnabled: false })).toBe(
      false,
    );
    expect(canAuthorUsePublicVisibility({ isVerified: false, publicPostingEnabled: true })).toBe(
      false,
    );
    expect(canAuthorUsePublicVisibility({ isVerified: false, publicPostingEnabled: false })).toBe(
      false,
    );
  });

  it("isExplicitConnectPostVisibility only accepts known enum strings", () => {
    for (const v of CONNECT_POST_VISIBILITIES) {
      expect(isExplicitConnectPostVisibility(v)).toBe(true);
    }
    expect(isExplicitConnectPostVisibility("garbage")).toBe(false);
    expect(isExplicitConnectPostVisibility(undefined)).toBe(false);
    expect(isExplicitConnectPostVisibility(null)).toBe(false);
    expect(isExplicitConnectPostVisibility(42)).toBe(false);
  });

  it("defaultConnectPostVisibility is always friends", () => {
    expect(defaultConnectPostVisibility()).toBe("friends");
  });
});

describe("canViewConnectPost", () => {
  const base = {
    authorId: "author-1",
    viewerId: "viewer-1",
    isBlocked: false,
    isFriend: false,
    isFollower: false,
    isInSelectedAudience: false,
  };

  it("author can always see their own post regardless of visibility", () => {
    for (const visibility of CONNECT_POST_VISIBILITIES) {
      expect(
        canViewConnectPost({ ...base, visibility, viewerId: base.authorId }),
      ).toBe(true);
    }
  });

  it("a block always wins, even for public posts / own-author edge cases aside", () => {
    expect(canViewConnectPost({ ...base, visibility: "public", isBlocked: true })).toBe(false);
    expect(
      canViewConnectPost({ ...base, visibility: "public", isBlocked: true, isFriend: true }),
    ).toBe(false);
  });

  it("public is visible to any non-blocked viewer", () => {
    expect(canViewConnectPost({ ...base, visibility: "public" })).toBe(true);
  });

  it("followers is visible to followers and friends only", () => {
    expect(canViewConnectPost({ ...base, visibility: "followers" })).toBe(false);
    expect(canViewConnectPost({ ...base, visibility: "followers", isFollower: true })).toBe(true);
    expect(canViewConnectPost({ ...base, visibility: "followers", isFriend: true })).toBe(true);
  });

  it("friends is visible only to friends", () => {
    expect(canViewConnectPost({ ...base, visibility: "friends" })).toBe(false);
    expect(canViewConnectPost({ ...base, visibility: "friends", isFollower: true })).toBe(false);
    expect(canViewConnectPost({ ...base, visibility: "friends", isFriend: true })).toBe(true);
  });

  it("selected_friends requires friendship AND explicit audience membership", () => {
    expect(canViewConnectPost({ ...base, visibility: "selected_friends" })).toBe(false);
    expect(
      canViewConnectPost({ ...base, visibility: "selected_friends", isFriend: true }),
    ).toBe(false);
    expect(
      canViewConnectPost({
        ...base,
        visibility: "selected_friends",
        isInSelectedAudience: true,
      }),
    ).toBe(false);
    expect(
      canViewConnectPost({
        ...base,
        visibility: "selected_friends",
        isFriend: true,
        isInSelectedAudience: true,
      }),
    ).toBe(true);
  });

  it("private is never visible to anyone but the author", () => {
    expect(
      canViewConnectPost({
        ...base,
        visibility: "private",
        isFriend: true,
        isFollower: true,
        isInSelectedAudience: true,
      }),
    ).toBe(false);
  });
});
