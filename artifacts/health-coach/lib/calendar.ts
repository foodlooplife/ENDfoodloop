// FoodLoop device-calendar integration.
//
// Lets the user push a confirmed booking or a daily-schedule window into their
// native device calendar with one tap (expo-calendar). Everything degrades
// cleanly:
//   • Web → no native calendar; we generate and download an .ics file instead.
//   • Native without permission → a clear "denied" outcome the caller surfaces
//     as a Hinweis (no dead button).
//   • Missing/unlinked module → "unsupported".
//
// Nothing here ever throws — callers get a typed CalendarOutcome and decide how
// to message it. No invented data: titles/times come from the booking/plan.
//
// Pure, platform-free helpers (parsing, .ics building, message copy) live in
// lib/calendarUtils.ts so they stay unit-testable without react-native.

import { Platform } from "react-native";

import {
  buildIcs,
  slugifyTitle,
  type CalendarEventInput,
  type CalendarOutcome,
  type CalendarPermissionStatus,
} from "./calendarUtils";

export {
  calendarOutcomeMessage,
  dateFromBookingISO,
  isScheduleCalendarable,
  parseScheduleWindow,
} from "./calendarUtils";
export type {
  CalendarEventInput,
  CalendarOutcome,
  CalendarPermissionStatus,
} from "./calendarUtils";

// ---------------------------------------------------------------------------
// Guarded module loading (mirrors lib/nativeHealth.ts)
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
// expo-calendar has no web implementation, so we only ever require it on
// native. Metro needs a string-literal require; the try/catch keeps a missing
// or unlinked module from throwing (degrades to null → "unsupported").
function loadCalendar(): any | null {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-calendar");
    return mod ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Availability + permission
// ---------------------------------------------------------------------------

/** True when there is some way to add the event (native module or web .ics). */
export function isCalendarSupported(): boolean {
  if (Platform.OS === "web") return typeof document !== "undefined";
  return !!loadCalendar();
}

export async function getCalendarPermissionStatus(): Promise<CalendarPermissionStatus> {
  if (Platform.OS === "web") return "web";
  const Cal = loadCalendar();
  if (!Cal) return "unsupported";
  try {
    const p = await Cal.getCalendarPermissionsAsync();
    if (p.granted) return "granted";
    return p.canAskAgain ? "undetermined" : "denied";
  } catch {
    return "unsupported";
  }
}

/** Request calendar access. Returns true only when granted. */
export async function requestCalendarPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const Cal = loadCalendar();
  if (!Cal) return false;
  try {
    const p = await Cal.requestCalendarPermissionsAsync();
    return !!p.granted;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Calendar resolution + event creation
// ---------------------------------------------------------------------------

async function resolveWritableCalendarId(Cal: any): Promise<string | null> {
  try {
    if (Platform.OS === "ios") {
      const def = await Cal.getDefaultCalendarAsync();
      if (def?.id) return def.id;
    }
    const cals = (await Cal.getCalendarsAsync(Cal.EntityTypes.EVENT)) as any[];
    const writable =
      cals.find((x) => x.allowsModifications && x.isPrimary) ??
      cals.find((x) => x.allowsModifications);
    return writable?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Add a single event to the device calendar. On web, downloads an .ics file as
 * a clean fallback. Never throws.
 */
export async function addEventToCalendar(
  input: CalendarEventInput,
): Promise<CalendarOutcome> {
  const end = new Date(input.start.getTime() + Math.max(1, input.durationMin) * 60000);

  if (Platform.OS === "web") {
    const ok = downloadIcs(input, end);
    return ok ? { ok: true, method: "ics" } : { ok: false, reason: "unsupported" };
  }

  const Cal = loadCalendar();
  if (!Cal) return { ok: false, reason: "unsupported" };

  try {
    const perm = await Cal.requestCalendarPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: "denied" };

    const calendarId = await resolveWritableCalendarId(Cal);
    if (!calendarId) return { ok: false, reason: "no_calendar" };

    const eventId: string = await Cal.createEventAsync(calendarId, {
      title: input.title,
      startDate: input.start,
      endDate: end,
      location: input.location,
      notes: input.notes,
      alarms: [{ relativeOffset: -30 }],
    });
    return { ok: true, method: "calendar", eventId };
  } catch {
    return { ok: false, reason: "error" };
  }
}

// ---------------------------------------------------------------------------
// Web .ics fallback
// ---------------------------------------------------------------------------

/** Trigger an .ics download in the browser. Returns false if not possible. */
function downloadIcs(input: CalendarEventInput, end: Date): boolean {
  if (typeof document === "undefined") return false;
  try {
    const ics = buildIcs(input, end);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugifyTitle(input.title)}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
