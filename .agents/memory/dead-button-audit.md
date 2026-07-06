---
name: Dead-button audit playbook
description: How to distinguish real dead/no-op interactive elements from intentional patterns in FoodLoop, and where the recurring gaps tend to live.
---

Empty `onPress={() => {}}` handlers in this codebase are overwhelmingly **intentional** — they're the standard modal-backdrop-tap-to-dismiss-without-bubbling pattern, not bugs. Before "fixing" one, check whether it wraps a backdrop/overlay View for a sheet or modal; if so, leave it.

Real dead buttons instead tend to hide as:
- Icons with **no `onPress` prop at all** (not even a no-op) — these are the actual bugs, e.g. action-column icons copy-pasted without wiring.
- An `onPress` that only calls `tapFeedback()`/shows a toast with no persisted state change, when a sibling action in the same component *does* persist (e.g. "join" persists, "save/bookmark" only toasts).
- Explorer-subagent audits often produce false positives (e.g. flagging a `disabled={!onOpen}` guard, or a Pressable whose caller always passes `onPress`) — always read the actual call sites before treating a finding as a bug.

**How to apply:** when asked to find dead/no-op buttons, grep for icon-only Pressables without onPress and for onPress bodies that are toast-only, then manually verify each against callers/siblings rather than trusting a first-pass audit list.
