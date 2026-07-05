---
name: Routine reminder one-shot window
description: Why per-pillar routine reminders schedule a window of one-shots, not a single "tomorrow" one-shot, once today's routine is done
---

# Routine reminder one-shot window

Once today's routine is fully decided (done/skipped), the repeating daily notification trigger is replaced with a one-shot so it doesn't fire again today. That one-shot only gets rearmed into a repeating trigger the next time the app runs the scheduling effect (keyed on `todayDate`).

**Rule:** never schedule just a single "tomorrow" one-shot for this suppression. Schedule a whole window of one-shots (`ONE_SHOT_REMINDER_WINDOW_DAYS` in `lib/routineReminderUtils.ts`, currently 14), each under its own fixed per-day identifier (`foodloop_routine_<pillar>_d<offset>`), and always cancel the full set of possible identifiers before rescheduling.

**Why:** iOS never re-arms a repeating trigger on its own, and app code can't run in the background to fix it. A single one-shot for "tomorrow" means a user who doesn't reopen the app for multiple days gets exactly one more reminder, then permanent silence — a real regression users can't see coming.

**How to apply:** if you touch pillar routine reminder scheduling, keep the cancel-set and schedule-set identifier lists in sync (same day-offset range on both sides) or you'll either leak stale one-shots or fail to suppress today's instance. The window is finite — see the open follow-up on covering absences longer than the window.
