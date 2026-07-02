---
name: Mind pillar 4-tab IA
description: Mind detail screen uses 4 tabs (Übersicht/Track/Einblicke/Verlauf) while other pillars keep 6 — don't re-add Plan/Bibliothek for Mind.
---

# Mind pillar 4-tab IA

The Mind pillar detail screen was restructured to exactly 4 tabs: **Übersicht · Track · Einblicke · Verlauf**. Recover/Move keep the legacy 6-tab structure (Übersicht/Plan/Einblicke/Messen/Bibliothek/Verlauf); Fuel has its own dedicated screen.

**Rules:**
- The `TABS` array in the pillar detail screen is conditional on `pk === "mind"`. Do not re-introduce `plan` or `library` tab keys for Mind.
- Mind's **Track** tab is the merge point: check-in CTA first, then Mentales Tracking, loop suggestions, guided protocols, the former Plan content (Atem-Player, Fokus, Journaling, Interventions-Matcher, Resilienz), Tagesartikel, Protokoll heute, Metriken, and the Bibliothek as a **collapsible search section** at the end (reuses `LibraryTab` inside `CollapsibleLibrarySection`).
- Legacy deep links `?tab=plan` / `?tab=library` for Mind are normalized to `track` in the screen; external code should link `?tab=track`.
- **Einblicke** must stay analysis-only (no start buttons as primary function). Personal learnings are computed inline in the component from existing history data — never in pillarEngines/scoreEngine.
- Mind **Verlauf** includes today's check-in as a non-removable entry (`hideRemove` on HistoryEntry) plus protocol completions with time/duration/feeling (duration looked up from PROTOCOL_LIBRARY by protocolId).

**Why:** The 6-tab structure duplicated protocols across Plan and Bibliothek, and "Messen" was really check-in output, not a distinct area. If other pillars get the same IA later, follow the Mind pattern.
