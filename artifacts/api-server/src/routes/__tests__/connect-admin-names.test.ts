/**
 * Regression test for Task #1098: the Connect admin review dashboard must
 * show the applicant's real name/@username and the reviewing admin's name
 * instead of raw user IDs.
 *
 * `shape()` is the single place that turns a
 * `connect_verification_applications` row + resolved-name metadata into the
 * API response the admin dashboard renders. This locks in the mapping so a
 * future refactor can't silently regress back to raw-ID display.
 */

import { describe, it, expect } from "vitest";
import { shape } from "../connectAdmin";

function baseRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "app-1",
    userId: "user-1",
    accountType: "creator",
    links: [],
    reason: "Ich teile seit Jahren Ernährungspläne.",
    topics: [],
    healthDisclosureConsent: false,
    status: "under_review",
    reviewNote: null,
    reviewedByUserId: null,
    submittedAt: new Date("2026-06-01T00:00:00.000Z"),
    createdAt: new Date("2026-06-01T00:00:00.000Z"),
    reviewedAt: null,
    updatedAt: new Date("2026-06-01T00:00:00.000Z"),
    ...overrides,
  } as unknown as Parameters<typeof shape>[0];
}

describe("connectAdmin shape() — applicant/reviewer name resolution", () => {
  it("uses the resolved applicant name/username, never the raw userId", () => {
    const row = baseRow({ userId: "324de8ad-f8b8-4cbb-b355-a77d76c42d18" });
    const out = shape(row, {
      applicantName: "Benedict Braun",
      applicantUsername: "benedict",
      reviewerName: null,
    });

    expect(out.displayName).toBe("Benedict Braun");
    expect(out.username).toBe("benedict");
    expect(out.userId).toBe("324de8ad-f8b8-4cbb-b355-a77d76c42d18");
  });

  it("uses the resolved reviewer name alongside reviewedByUserId, never in place of it", () => {
    const row = baseRow({
      reviewedByUserId: "54fefcc9-061b-43fc-bfa8-9e9e26364588",
      reviewNote: "Bitte noch Nachweis prüfen",
      reviewedAt: new Date("2026-06-02T00:00:00.000Z"),
    });
    const out = shape(row, {
      applicantName: "Benedict Braun",
      applicantUsername: null,
      reviewerName: "Felix Stark",
    });

    expect(out.reviewedByUserId).toBe("54fefcc9-061b-43fc-bfa8-9e9e26364588");
    expect(out.reviewerName).toBe("Felix Stark");
  });

  it("falls back to an empty displayName and null reviewerName when no meta is resolved (never surfaces a raw ID as the name)", () => {
    const row = baseRow({ reviewedByUserId: "54fefcc9-061b-43fc-bfa8-9e9e26364588" });
    const out = shape(row);

    expect(out.displayName).toBe("");
    expect(out.username).toBeNull();
    expect(out.reviewerName).toBeNull();
    expect(out.reviewedByUserId).toBe("54fefcc9-061b-43fc-bfa8-9e9e26364588");
  });
});
