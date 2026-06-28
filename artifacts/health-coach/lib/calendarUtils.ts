// Pure (platform-free) helpers for the device-calendar integration.
//
// Kept separate from lib/calendar.ts so they can be unit-tested without pulling
// in react-native (which esbuild/tsx cannot transform). lib/calendar.ts
// re-exports everything here.

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CalendarEventInput {
  title: string;
  /** Event start as a real Date (local time). */
  start: Date;
  /** Duration in minutes; end = start + durationMin. */
  durationMin: number;
  location?: string;
  notes?: string;
}

export type CalendarOutcome =
  | { ok: true; method: "calendar" | "ics"; eventId?: string }
  | { ok: false; reason: "denied" | "no_calendar" | "unsupported" | "error" };

export type CalendarPermissionStatus =
  | "granted"
  | "denied"
  | "undetermined"
  | "web"
  | "unsupported";

// ---------------------------------------------------------------------------
// Schedule-window parsing (Today operating plan → calendar event)
// ---------------------------------------------------------------------------

const SCHEDULE_DEFAULT_MIN = 30;

/**
 * Turn a schedule-row time string into a concrete start Date + duration on
 * `baseDate`. Handles a range ("16:30–18:00") and a single clock time
 * ("22:30" → a 30-min reminder). Returns null for non-clock strings
 * (e.g. "2.5 L", "Evidenz: A", "07:30 · 12:30 · 19:00", "Sanft, vormittags").
 */
export function parseScheduleWindow(
  time: string | undefined,
  baseDate: Date = new Date(),
): { start: Date; durationMin: number } | null {
  if (!time) return null;

  // Multiple times separated by "·" (meals) are not a single bookable window.
  if (time.includes("·")) return null;

  const range = time.match(/^\s*(\d{1,2}):(\d{2})\s*[–\-]\s*(\d{1,2}):(\d{2})\s*$/);
  if (range) {
    const sh = +range[1];
    const sm = +range[2];
    const eh = +range[3];
    const em = +range[4];
    let dur = eh * 60 + em - (sh * 60 + sm);
    if (dur <= 0) dur += 24 * 60; // window wraps past midnight
    const start = atTime(baseDate, sh, sm);
    return { start, durationMin: dur };
  }

  const single = time.match(/^\s*(\d{1,2}):(\d{2})\s*$/);
  if (single) {
    const start = atTime(baseDate, +single[1], +single[2]);
    return { start, durationMin: SCHEDULE_DEFAULT_MIN };
  }

  return null;
}

/** Whether a schedule-row time string is something we can add to a calendar. */
export function isScheduleCalendarable(time: string | undefined): boolean {
  return parseScheduleWindow(time) !== null;
}

function atTime(base: Date, h: number, m: number): Date {
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Build a Date from a "YYYY-MM-DD" date and "HH:MM" time (local). */
export function dateFromBookingISO(dateISO: string, time: string): Date {
  const [y, mo, d] = dateISO.split("-").map((x) => parseInt(x, 10));
  const m = time.match(/(\d{1,2}):(\d{2})/);
  const hh = m ? +m[1] : 9;
  const mm = m ? +m[2] : 0;
  return new Date(y || 1970, (mo || 1) - 1, d || 1, hh, mm, 0, 0);
}

// ---------------------------------------------------------------------------
// iCalendar (.ics) building
// ---------------------------------------------------------------------------

/** Format a Date as a floating (local, no-Z) iCalendar timestamp. */
function icsLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `T${p(d.getHours())}${p(d.getMinutes())}00`
  );
}

/** Format a Date as a UTC (Z) iCalendar timestamp (for DTSTAMP). */
function icsUtc(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`
  );
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** Build a single-event VCALENDAR string with a 30-minute reminder. */
export function buildIcs(input: CalendarEventInput, end: Date): string {
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2)}@foodloop`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FoodLoop//Health//DE",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${icsUtc(new Date())}`,
    `DTSTART:${icsLocal(input.start)}`,
    `DTEND:${icsLocal(end)}`,
    `SUMMARY:${icsEscape(input.title)}`,
  ];
  if (input.location) lines.push(`LOCATION:${icsEscape(input.location)}`);
  if (input.notes) lines.push(`DESCRIPTION:${icsEscape(input.notes)}`);
  lines.push("BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "END:VALARM");
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function slugifyTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "termin";
}

// ---------------------------------------------------------------------------
// User-facing message helpers (German)
// ---------------------------------------------------------------------------

/** Title + body for an Alert describing the outcome. */
export function calendarOutcomeMessage(
  o: CalendarOutcome,
  eventTitle: string,
): { title: string; body: string } {
  if (o.ok) {
    if (o.method === "ics") {
      return {
        title: "Kalenderdatei erstellt",
        body: `„${eventTitle}" wurde als .ics-Datei heruntergeladen. Öffne sie, um den Termin in deinen Kalender zu übernehmen.`,
      };
    }
    return {
      title: "Im Kalender gespeichert",
      body: `„${eventTitle}" wurde mit einer Erinnerung (30 Min vorher) in deinen Gerätekalender übernommen.`,
    };
  }
  switch (o.reason) {
    case "denied":
      return {
        title: "Kalenderzugriff nötig",
        body: "Erlaube FoodLoop den Kalenderzugriff in den Einstellungen, um Termine zu übernehmen.",
      };
    case "no_calendar":
      return {
        title: "Kein Kalender gefunden",
        body: "Auf diesem Gerät ist kein beschreibbarer Kalender eingerichtet.",
      };
    case "unsupported":
      return {
        title: "Nicht verfügbar",
        body: "Das Hinzufügen zum Kalender ist auf dieser Plattform nicht verfügbar.",
      };
    default:
      return {
        title: "Fehler",
        body: "Der Termin konnte nicht hinzugefügt werden. Bitte versuche es erneut.",
      };
  }
}
