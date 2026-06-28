// FoodLoop Buddy Invite — lightweight invite-code flow for real tandem buddies.
//
// No backend needed: codes are generated locally, shared via the native Share
// sheet, and entered by the friend. A "RealBuddy" record is stored in
// AsyncStorage under a separate key that survives demo resets.

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/1/0 confusion

/** Generate a new 8-character invite code, formatted as XXXX-XXXX. */
export function generateInviteCode(): string {
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** Strip dashes and upper-case so the user can type XXXX-XXXX or xxxxxxxx. */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** A valid code has exactly 8 alphanumeric chars (after normalization). */
export function isValidCode(raw: string): boolean {
  return normalizeCode(raw).length === 8;
}

/** Format a raw 8-char code as XXXX-XXXX for display. */
export function formatCode(raw: string): string {
  const n = normalizeCode(raw);
  if (n.length !== 8) return raw;
  return `${n.slice(0, 4)}-${n.slice(4)}`;
}

/**
 * Compute the buddy's streak from their confirmed check-in dates.
 * A "streak" is the number of consecutive days ending on `todayDate` or
 * `yesterdayDate` where the buddy was confirmed as having checked in.
 */
export function buddyCheckinStreak(checkinDates: string[], todayDate: string): number {
  if (checkinDates.length === 0) return 0;
  const unique = Array.from(new Set(checkinDates)).sort();
  const today = new Date(todayDate);
  let streak = 0;
  // Walk backwards from today
  for (let offset = 0; offset < 365; offset++) {
    const d = new Date(today);
    d.setDate(d.getDate() - offset);
    const iso = d.toISOString().slice(0, 10);
    if (unique.includes(iso)) {
      streak++;
    } else if (offset === 0) {
      // today not checked in yet — look at yesterday as current tail
      continue;
    } else {
      break;
    }
  }
  return streak;
}
