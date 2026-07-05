/**
 * Unit tests: Connect post visibility hard rule (task #1086).
 *
 * "public" / "followers" visibility may ONLY ever be persisted for an author
 * with isVerified===true AND publicPostingEnabled===true. Every other
 * combination must clamp down to "friends". This is the single most
 * important guarantee in the Connect backend — exercised exhaustively here
 * with no DB dependency.
 */

import { describe, it, expect } from "vitest";
import {
  resolveConnectPostVisibility,
  canViewConnectPost,
  CONNECT_POST_VISIBILITIES,
  type ConnectAuthorGate,
} from "../connectVisibility";

describe("resolveConnectPostVisibility", () => {
  const verifiedAndOptedIn: ConnectAuthorGate = {
    isVerified: true,
    publicPostingEnabled: true,
  };

  it("allows public for a verified + opted-in author", () => {
    expect(resolveConnectPostVisibility("public", verifiedAndOptedIn)).toBe("public");
  });

  it("allows followers for a verified + opted-in author", () => {
    expect(resolveConnectPostVisibility("followers", verifiedAndOptedIn)).toBe("followers");
  });

  it("clamps public -> friends when unverified, even if publicPostingEnabled is true", () => {
    expect(
      resolveConnectPostVisibility("public", {
        isVerified: false,
        publicPostingEnabled: true,
      }),
    ).toBe("friends");
  });

  it("clamps followers -> friends when unverified", () => {
    expect(
      resolveConnectPostVisibility("followers", {
        isVerified: false,
        publicPostingEnabled: true,
      }),
    ).toBe("friends");
  });

  it("clamps public -> friends when verified but publicPostingEnabled is false", () => {
    expect(
      resolveConnectPostVisibility("public", {
        isVerified: true,
        publicPostingEnabled: false,
      }),
    ).toBe("friends");
  });

  it("clamps followers -> friends when verified but publicPostingEnabled is false", () => {
    expect(
      resolveConnectPostVisibility("followers", {
        isVerified: true,
        publicPostingEnabled: false,
      }),
    ).toBe("friends");
  });

  it("clamps public -> friends when neither flag is set", () => {
    expect(
      resolveConnectPostVisibility("public", {
        isVerified: false,
        publicPostingEnabled: false,
      }),
    ).toBe("friends");
  });

  it("never gates non-public visibilities on author flags", () => {
    const unauthorizedAuthor: ConnectAuthorGate = {
      isVerified: false,
      publicPostingEnabled: false,
    };
    expect(resolveConnectPostVisibility("friends", unauthorizedAuthor)).toBe("friends");
    expect(resolveConnectPostVisibility("selected_friends", unauthorizedAuthor)).toBe(
      "selected_friends",
    );
    expect(resolveConnectPostVisibility("private", unauthorizedAuthor)).toBe("private");
  });

  it("defaults to friends for missing/invalid/unknown values", () => {
    expect(resolveConnectPostVisibility(undefined, verifiedAndOptedIn)).toBe("friends");
    expect(resolveConnectPostVisibility(null, verifiedAndOptedIn)).toBe("friends");
    expect(resolveConnectPostVisibility(42, verifiedAndOptedIn)).toBe("friends");
    expect(resolveConnectPostVisibility("literally_anything_else", verifiedAndOptedIn)).toBe(
      "friends",
    );
  });

  it("exhaustively clamps every gated visibility for every non-authorized flag combination", () => {
    const flagCombos: ConnectAuthorGate[] = [
      { isVerified: false, publicPostingEnabled: false },
      { isVerified: false, publicPostingEnabled: true },
      { isVerified: true, publicPostingEnabled: false },
    ];
    for (const visibility of ["public", "followers"] as const) {
      for (const gate of flagCombos) {
        expect(resolveConnectPostVisibility(visibility, gate)).toBe("friends");
      }
    }
  });

  it("returns a value that is always one of the known enum values", () => {
    for (const requested of [
      "public",
      "followers",
      "friends",
      "selected_friends",
      "private",
      "garbage",
      undefined,
      null,
      123,
      {},
    ]) {
      const result = resolveConnectPostVisibility(requested, verifiedAndOptedIn);
      expect(CONNECT_POST_VISIBILITIES).toContain(result);
    }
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
