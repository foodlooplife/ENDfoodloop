---
name: Routine reminder one-shot window
description: Why per-pillar routine reminders schedule a window of one-shots, not a single "tomorrow" one-shot, once today's routine is done
---

# Routine reminder one-shot window

Once today's routine is fully decided (done/skipped), today's instance must be suppressed WITHOUT the reminder ever going permanently silent. The choice hinges on whether the pillar's reminder time has already elapsed today (`reminderTimeElapsed` on `PillarReminderEntry`, computed in the hook from `now`):

- **Done AFTER the reminder time elapsed (the common path — the reminder is what prompts completion):** re-arm the plain **repeating** daily trigger. iOS schedules its next occurrence for *tomorrow*, so today stays suppressed AND it fires once/day forever — surviving an absence of ANY length. This is the fix for reminders dying after the finite window ran out.
- **Done BEFORE the reminder time (rare early completion):** a repeating trigger would still fire again later today, so fall back to a finite window of one-shots (`ONE_SHOT_REMINDER_WINDOW_DAYS`, currently 14), each under its own fixed per-day identifier (`foodloop_routine_<pillar>_d<offset>`). This bridge is bounded but self-heals: the next app activity after the reminder time passes upgrades it to the repeating trigger.

**Rule:** never schedule just a single "tomorrow" one-shot for suppression; and prefer the repeating trigger (unbounded) over the finite one-shot window whenever the reminder time has already elapsed. Always cancel the full identifier set (repeating id + every one-shot day-offset) before rescheduling.

**Why:** iOS never re-arms a repeating trigger on its own and app code can't run in the background. A finite one-shot window means a user away longer than the window gets permanent silence. A repeating trigger has no expiry, but its next occurrence is always the next matching time — so it can only be used for suppression once today's time has passed; otherwise it would re-fire today.

**How to apply:** if you touch this scheduling, keep the cancel-set and schedule-set identifier lists in sync (same day-offset range) and fold `reminderTimeElapsed` into the idempotency key alongside `doneToday` — otherwise the effect skips the reschedule that upgrades a one-shot bridge into the everlasting repeating trigger. The only remaining bounded corner is early-completion + a >14-day absence, which needs background/push to fully close (out of local-notification reach).
