import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

const STORAGE_KEY = "@foodloop/feedback_nudge_v1";
const SESSIONS_NEEDED = 5;
const DISMISS_DAYS = 14;

function currentWeekKey(): string {
  const d = new Date();
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(
    ((d.getTime() - jan1.getTime()) / 86_400_000 + jan1.getDay() + 1) / 7,
  );
  return `${d.getFullYear()}-W${week}`;
}

interface NudgeState {
  weekKey: string;
  count: number;
  dismissedAt: number | null;
}

export function useFeedbackNudge() {
  const [state, setState] = useState<NudgeState | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      let parsed: NudgeState = {
        weekKey: currentWeekKey(),
        count: 0,
        dismissedAt: null,
      };
      try {
        if (raw) parsed = JSON.parse(raw);
      } catch {}
      const wk = currentWeekKey();
      const next: NudgeState = {
        weekKey: wk,
        count: parsed.weekKey === wk ? parsed.count + 1 : 1,
        dismissedAt: parsed.dismissedAt,
      };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      setState(next);
    }).catch(() => {});
  }, []);

  const dismiss = () => {
    setState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, dismissedAt: Date.now() };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  if (!state) return { shouldShow: false, dismiss };

  const dismissExpired =
    state.dismissedAt == null ||
    Date.now() - state.dismissedAt > DISMISS_DAYS * 86_400_000;

  const shouldShow = state.count >= SESSIONS_NEEDED && dismissExpired;

  return { shouldShow, dismiss };
}
