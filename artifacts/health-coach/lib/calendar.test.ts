import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildIcs,
  calendarOutcomeMessage,
  dateFromBookingISO,
  isScheduleCalendarable,
  parseScheduleWindow,
} from "./calendarUtils";

const BASE = new Date(2026, 5, 28, 0, 0, 0, 0); // 2026-06-28 local

test("parseScheduleWindow parses a HH:MM–HH:MM range", () => {
  const w = parseScheduleWindow("16:30–18:00", BASE);
  assert.ok(w);
  assert.equal(w!.durationMin, 90);
  assert.equal(w!.start.getHours(), 16);
  assert.equal(w!.start.getMinutes(), 30);
});

test("parseScheduleWindow parses a hyphen range too", () => {
  const w = parseScheduleWindow("09:00-11:00", BASE);
  assert.ok(w);
  assert.equal(w!.durationMin, 120);
});

test("parseScheduleWindow handles a single clock time as a 30-min default", () => {
  const w = parseScheduleWindow("22:30", BASE);
  assert.ok(w);
  assert.equal(w!.durationMin, 30);
  assert.equal(w!.start.getHours(), 22);
});

test("parseScheduleWindow wraps a window past midnight", () => {
  const w = parseScheduleWindow("23:30–00:30", BASE);
  assert.ok(w);
  assert.equal(w!.durationMin, 60);
});

test("parseScheduleWindow rejects non-clock strings", () => {
  assert.equal(parseScheduleWindow("2.5 L", BASE), null);
  assert.equal(parseScheduleWindow("Evidenz: A", BASE), null);
  assert.equal(parseScheduleWindow("Sanft, vormittags", BASE), null);
  assert.equal(parseScheduleWindow(undefined, BASE), null);
});

test("parseScheduleWindow rejects multi-time meal strings", () => {
  assert.equal(parseScheduleWindow("07:30 · 12:30 · 19:00", BASE), null);
});

test("isScheduleCalendarable mirrors parseScheduleWindow", () => {
  assert.equal(isScheduleCalendarable("16:30–18:00"), true);
  assert.equal(isScheduleCalendarable("22:30"), true);
  assert.equal(isScheduleCalendarable("2.5 L"), false);
  assert.equal(isScheduleCalendarable(undefined), false);
});

test("dateFromBookingISO combines date + HH:MM time", () => {
  const d = dateFromBookingISO("2026-06-28", "07:15");
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 5);
  assert.equal(d.getDate(), 28);
  assert.equal(d.getHours(), 7);
  assert.equal(d.getMinutes(), 15);
});

test("dateFromBookingISO tolerates an embedded time label", () => {
  const d = dateFromBookingISO("2026-01-05", "18:00 Uhr");
  assert.equal(d.getHours(), 18);
  assert.equal(d.getMinutes(), 0);
});

test("buildIcs emits a valid single-event VCALENDAR with an alarm", () => {
  const start = new Date(2026, 5, 28, 16, 30, 0, 0);
  const end = new Date(2026, 5, 28, 18, 0, 0, 0);
  const ics = buildIcs({ title: "Yoga; Flow, sanft", start, durationMin: 90, location: "Berlin" }, end);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /END:VCALENDAR/);
  assert.match(ics, /DTSTART:20260628T163000/);
  assert.match(ics, /DTEND:20260628T180000/);
  assert.match(ics, /SUMMARY:Yoga\\; Flow\\, sanft/); // escaped ; and ,
  assert.match(ics, /LOCATION:Berlin/);
  assert.match(ics, /TRIGGER:-PT30M/);
});

test("calendarOutcomeMessage gives distinct copy per outcome", () => {
  assert.match(calendarOutcomeMessage({ ok: true, method: "calendar" }, "X").title, /Kalender/);
  assert.match(calendarOutcomeMessage({ ok: true, method: "ics" }, "X").title, /Kalenderdatei/);
  assert.match(calendarOutcomeMessage({ ok: false, reason: "denied" }, "X").title, /nötig/);
});
