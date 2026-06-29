/**
 * Unit tests: partner profile reminder scheduler.
 *
 * Goal
 * ----
 * `sendPendingProfileReminders` must:
 *   1. Query only partners approved ≥ 48 h ago with no prior reminder and no
 *      completed profile — verified by inspecting the drizzle-orm predicates
 *      passed to the WHERE clause.
 *   2. Send a reminder email and mark `profileReminderSentAt` on success.
 *   3. Skip the DB write when the mailer returns "failed" or "skipped".
 *   4. Skip the DB write when the mailer throws unexpectedly, and continue
 *      processing remaining partners.
 *
 * Mock strategy
 * -------------
 * • `drizzle-orm` operators (`lt`, `isNull`, `isNotNull`, `eq`, `and`) are
 *   replaced with spy wrappers that capture their arguments. This lets us
 *   assert exactly what predicates were built — including the 48-hour cutoff
 *   date — without a real database.
 * • `@workspace/db` is stubbed via vi.hoisted handles. The table object
 *   carries string sentinels for every column so assertions read clearly.
 * • The mailer module is fully replaced; no Resend calls are made.
 * • Logger is silenced.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";

// ---------------------------------------------------------------------------
// Shared mock handles — hoisted so they're available inside vi.mock factories.
// ---------------------------------------------------------------------------

const {
  dbSelectChain,
  dbUpdateChain,
  sendReminderMock,
  ltMock,
  isNullMock,
  isNotNullMock,
  eqMock,
  TABLE_COLS,
} = vi.hoisted(() => {
  const dbSelectChain = {
    from: vi.fn().mockReturnThis() as unknown as {
      from: unknown;
      where: unknown;
    },
    where: vi.fn().mockResolvedValue([]) as unknown as {
      from: unknown;
      where: unknown;
    },
  };

  const dbUpdateChain = {
    set: vi.fn().mockReturnThis() as unknown as { set: unknown; where: unknown },
    where: vi.fn().mockResolvedValue(undefined) as unknown as {
      set: unknown;
      where: unknown;
    },
  };

  const sendReminderMock = vi.fn();

  // Spy wrappers around drizzle-orm operators so we can assert which
  // predicates were built and what values were passed (e.g. the 48-h cutoff).
  const ltMock = vi.fn((col: unknown, val: unknown) => ({
    _brand: "lt",
    col,
    val,
  }));
  const isNullMock = vi.fn((col: unknown) => ({ _brand: "isNull", col }));
  const isNotNullMock = vi.fn((col: unknown) => ({
    _brand: "isNotNull",
    col,
  }));
  const eqMock = vi.fn((col: unknown, val: unknown) => ({
    _brand: "eq",
    col,
    val,
  }));

  const TABLE_COLS = {
    id: "col:id",
    email: "col:email",
    contactPerson: "col:contactPerson",
    status: "col:status",
    profileCompletedAt: "col:profileCompletedAt",
    profileReminderSentAt: "col:profileReminderSentAt",
    approvedAt: "col:approvedAt",
  } as const;

  return {
    dbSelectChain,
    dbUpdateChain,
    sendReminderMock,
    ltMock,
    isNullMock,
    isNotNullMock,
    eqMock,
    TABLE_COLS,
  };
});

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

// Drizzle-orm operators are replaced with spies that still return a
// structured token so `and(...)` receives them as-is.
vi.mock("drizzle-orm", () => ({
  and: (...args: unknown[]) => ({ _brand: "and", args }),
  eq: eqMock,
  isNull: isNullMock,
  isNotNull: isNotNullMock,
  lt: ltMock,
}));

vi.mock("@workspace/db", () => ({
  db: {
    select: vi.fn(() => dbSelectChain),
    update: vi.fn(() => dbUpdateChain),
  },
  partnerApplicationsTable: TABLE_COLS,
}));

vi.mock("../mail/mailer", () => ({
  sendPartnerProfileReminderEmail: sendReminderMock,
}));

vi.mock("../logger", () => ({
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
    child: () => ({
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    }),
  },
}));

// ---------------------------------------------------------------------------
// Import under test (after mocks)
// ---------------------------------------------------------------------------

import { sendPendingProfileReminders } from "../partnerProfileReminderScheduler";

// ---------------------------------------------------------------------------
// Helpers & fixtures
// ---------------------------------------------------------------------------

const HOUR_MS = 60 * 60 * 1000;
const REMINDER_DELAY_MS = 48 * HOUR_MS;
const NOW = new Date("2025-06-15T10:00:00.000Z");

const eligiblePartner = {
  id: "partner-001",
  email: "studio@example.com",
  contactPerson: "Anna Müller",
};

const selectWhere = dbSelectChain.where as unknown as Mock;
const updateSet = dbUpdateChain.set as unknown as Mock;
const updateWhere = dbUpdateChain.where as unknown as Mock;

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  selectWhere.mockReset();
  selectWhere.mockResolvedValue([]);
  updateSet.mockClear();
  updateWhere.mockClear();
  updateWhere.mockResolvedValue(undefined);
  sendReminderMock.mockReset();
  ltMock.mockClear();
  isNullMock.mockClear();
  isNotNullMock.mockClear();
  eqMock.mockClear();
});

// ---------------------------------------------------------------------------
// Tests: query predicate correctness
// ---------------------------------------------------------------------------

describe("sendPendingProfileReminders — query predicates", () => {
  it("uses a cutoff exactly 48 h before `now` in the lt() predicate", async () => {
    await sendPendingProfileReminders(NOW);

    const expectedCutoff = new Date(NOW.getTime() - REMINDER_DELAY_MS);
    expect(ltMock).toHaveBeenCalledWith(TABLE_COLS.approvedAt, expectedCutoff);
  });

  it("filters on status === 'approved'", async () => {
    await sendPendingProfileReminders(NOW);

    expect(eqMock).toHaveBeenCalledWith(TABLE_COLS.status, "approved");
  });

  it("filters on profileCompletedAt IS NULL (no completed profiles)", async () => {
    await sendPendingProfileReminders(NOW);

    expect(isNullMock).toHaveBeenCalledWith(TABLE_COLS.profileCompletedAt);
  });

  it("filters on profileReminderSentAt IS NULL (no prior reminder)", async () => {
    await sendPendingProfileReminders(NOW);

    expect(isNullMock).toHaveBeenCalledWith(TABLE_COLS.profileReminderSentAt);
  });

  it("filters on approvedAt IS NOT NULL (partner must have been approved)", async () => {
    await sendPendingProfileReminders(NOW);

    expect(isNotNullMock).toHaveBeenCalledWith(TABLE_COLS.approvedAt);
  });
});

// ---------------------------------------------------------------------------
// Tests: 48-hour boundary timing
// ---------------------------------------------------------------------------

describe("sendPendingProfileReminders — 48-hour boundary", () => {
  it("cutoff is exactly now minus 48 h (not 47 h, not 49 h)", async () => {
    const now = new Date("2025-06-15T12:00:00.000Z");
    await sendPendingProfileReminders(now);

    const expected = new Date(now.getTime() - REMINDER_DELAY_MS);
    const [, cutoff] = ltMock.mock.calls[0] as [unknown, Date];
    expect(cutoff.getTime()).toBe(expected.getTime());
  });

  it("cutoff differs when now is 1 hour later (timing is relative to now)", async () => {
    const now1 = new Date("2025-06-15T12:00:00.000Z");
    const now2 = new Date("2025-06-15T13:00:00.000Z");

    await sendPendingProfileReminders(now1);
    const [, cutoff1] = ltMock.mock.calls[0] as [unknown, Date];
    ltMock.mockClear();

    await sendPendingProfileReminders(now2);
    const [, cutoff2] = ltMock.mock.calls[0] as [unknown, Date];

    expect(cutoff2.getTime() - cutoff1.getTime()).toBe(HOUR_MS);
  });
});

// ---------------------------------------------------------------------------
// Tests: sends reminder on success
// ---------------------------------------------------------------------------

describe("sendPendingProfileReminders — sends reminder", () => {
  it("sends a reminder email to the candidate", async () => {
    selectWhere.mockResolvedValue([eligiblePartner]);
    sendReminderMock.mockResolvedValue({ status: "sent", id: "resend-abc" });

    await sendPendingProfileReminders(NOW);

    expect(sendReminderMock).toHaveBeenCalledOnce();
    expect(sendReminderMock).toHaveBeenCalledWith(
      eligiblePartner.email,
      expect.objectContaining({ name: eligiblePartner.contactPerson }),
    );
  });

  it("marks profileReminderSentAt = now after a successful send", async () => {
    selectWhere.mockResolvedValue([eligiblePartner]);
    sendReminderMock.mockResolvedValue({ status: "sent", id: "resend-abc" });

    await sendPendingProfileReminders(NOW);

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ profileReminderSentAt: NOW }),
    );
    expect(updateWhere).toHaveBeenCalled();
  });

  it("includes a profileUrl in the email payload", async () => {
    selectWhere.mockResolvedValue([eligiblePartner]);
    sendReminderMock.mockResolvedValue({ status: "sent", id: "resend-abc" });

    await sendPendingProfileReminders(NOW);

    const [, data] = sendReminderMock.mock.calls[0] as [
      string,
      { profileUrl: string },
    ];
    expect(data.profileUrl).toMatch(/https?:\/\//);
  });
});

// ---------------------------------------------------------------------------
// Tests: skips when no candidates (reminder already sent / profile completed)
// ---------------------------------------------------------------------------

describe("sendPendingProfileReminders — no candidates", () => {
  it("sends no email when the DB query returns no candidates", async () => {
    selectWhere.mockResolvedValue([]);

    await sendPendingProfileReminders(NOW);

    expect(sendReminderMock).not.toHaveBeenCalled();
  });

  it("does not write profileReminderSentAt when there are no candidates", async () => {
    selectWhere.mockResolvedValue([]);

    await sendPendingProfileReminders(NOW);

    expect(updateSet).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Tests: failed send must not mark reminder as sent
// ---------------------------------------------------------------------------

describe("sendPendingProfileReminders — failed send must not mark reminder as sent", () => {
  it("does not write profileReminderSentAt when the mailer returns 'failed'", async () => {
    selectWhere.mockResolvedValue([eligiblePartner]);
    sendReminderMock.mockResolvedValue({
      status: "failed",
      error: "Resend API timeout",
    });

    await sendPendingProfileReminders(NOW);

    expect(updateSet).not.toHaveBeenCalled();
  });

  it("does not write profileReminderSentAt when the mailer returns 'skipped'", async () => {
    selectWhere.mockResolvedValue([eligiblePartner]);
    sendReminderMock.mockResolvedValue({ status: "skipped" });

    await sendPendingProfileReminders(NOW);

    expect(updateSet).not.toHaveBeenCalled();
  });

  it("does not write profileReminderSentAt when the mailer throws unexpectedly", async () => {
    selectWhere.mockResolvedValue([eligiblePartner]);
    sendReminderMock.mockRejectedValue(new Error("network error"));

    await sendPendingProfileReminders(NOW);

    expect(updateSet).not.toHaveBeenCalled();
  });

  it("processes remaining partners even when one send throws", async () => {
    const second = {
      id: "partner-002",
      email: "gym@example.com",
      contactPerson: "Ben Schmidt",
    };
    selectWhere.mockResolvedValue([eligiblePartner, second]);
    sendReminderMock
      .mockRejectedValueOnce(new Error("network error"))
      .mockResolvedValueOnce({ status: "sent", id: "resend-xyz" });

    await sendPendingProfileReminders(NOW);

    expect(sendReminderMock).toHaveBeenCalledTimes(2);
    expect(updateSet).toHaveBeenCalledOnce();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ profileReminderSentAt: NOW }),
    );
  });
});
