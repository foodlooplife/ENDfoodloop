import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { buildDailyPlan, buildRecommendations } from "@/lib/recommendations";
import { computeScore } from "@/lib/scoreEngine";
import {
  annaProfile,
  defaultAudit,
  defaultConsents,
  defaultSources,
  demoChallenges,
  demoFeed,
  demoPartners,
  demoProducts,
  generateHistory,
} from "@/lib/demoData";
import {
  AuditEntry,
  CoachMessage,
  ConsentBlock,
  DailyCheckin,
  DataSource,
  DayMetrics,
  PlanAction,
  Recommendation,
  ScoreResult,
  UserProfile,
} from "@/lib/types";

interface FoodLoopState {
  profile: UserProfile;
  history: DayMetrics[];
  today: DayMetrics;
  score: ScoreResult;
  recommendations: Recommendation[];
  plan: PlanAction[];
  consents: ConsentBlock[];
  sources: DataSource[];
  audit: AuditEntry[];
  coachMessages: CoachMessage[];
  cart: string[];
  bookings: { id: string; partner: string; slot: string }[];

  hydrated: boolean;
  onboarded: boolean;
  joinedChallenges: string[];
  likedPosts: string[];
  checkin: DailyCheckin | null;

  togglePlanAction: (id: string) => void;
  submitCheckin: (c: Omit<DailyCheckin, "at" | "date">) => void;
  clearCheckin: () => void;
  toggleConsent: (id: string) => void;
  toggleSource: (id: string) => void;
  addCoachMessage: (m: CoachMessage) => void;
  clearCoach: () => void;
  addToCart: (id: string) => void;
  addBooking: (partner: string, slot: string) => void;
  updateProfile: (p: Partial<UserProfile>) => void;
  completeOnboarding: (p: Partial<UserProfile>) => void;
  resetOnboarding: () => void;
  toggleChallenge: (id: string) => void;
  toggleLike: (id: string) => void;
  reseed: () => void;
}

const FoodLoopContext = createContext<FoodLoopState | null>(null);

const STORAGE_KEY = "foodloop_state_v1";

interface Persisted {
  profile: UserProfile;
  consents: ConsentBlock[];
  sources: DataSource[];
  completedPlan: string[];
  cart: string[];
  bookings: { id: string; partner: string; slot: string }[];
  onboarded: boolean;
  joinedChallenges: string[];
  likedPosts: string[];
  checkin: DailyCheckin | null;
}

export function FoodLoopProvider({ children }: { children: React.ReactNode }) {
  const baseHistory = useMemo(() => generateHistory(), []);
  const [checkin, setCheckin] = useState<DailyCheckin | null>(null);

  // Today's metrics = generated baseline, overridden by the subjective check-in.
  // The score is genuinely recomputed from these inputs — the check-in is the
  // daily hook that moves the deterministic Biological Score.
  const today = useMemo<DayMetrics>(() => {
    const base = baseHistory[baseHistory.length - 1];
    // Only apply a check-in that belongs to today's date (auto-expires on rollover).
    if (!checkin || checkin.date !== base.date) return base;
    return {
      ...base,
      subjectiveRecovery: checkin.recovery,
      soreness: checkin.soreness,
      stress: checkin.stress,
      mood: checkin.mood,
      focus: checkin.focus,
      breathworkDone: base.breathworkDone || checkin.breathwork,
    };
  }, [baseHistory, checkin]);

  const history = useMemo(
    () => [...baseHistory.slice(0, -1), today],
    [baseHistory, today],
  );
  const score = useMemo(
    () => computeScore(today, baseHistory.slice(0, -1)),
    [today, baseHistory],
  );
  const recommendations = useMemo(() => buildRecommendations(score), [score]);

  const [profile, setProfile] = useState<UserProfile>(annaProfile);
  const [consents, setConsents] = useState<ConsentBlock[]>(defaultConsents);
  const [sources, setSources] = useState<DataSource[]>(defaultSources);
  const [audit] = useState<AuditEntry[]>(defaultAudit);
  const [plan, setPlan] = useState<PlanAction[]>(() => buildDailyPlan(score));
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [cart, setCart] = useState<string[]>([]);
  const [bookings, setBookings] = useState<
    { id: string; partner: string; slot: string }[]
  >([]);
  const [hydrated, setHydrated] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [joinedChallenges, setJoinedChallenges] = useState<string[]>([]);
  const [likedPosts, setLikedPosts] = useState<string[]>([]);

  // hydrate
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        try {
          const p: Persisted = JSON.parse(raw);
          if (p.profile) setProfile(p.profile);
          if (p.consents) setConsents(p.consents);
          if (p.sources) setSources(p.sources);
          if (p.cart) setCart(p.cart);
          if (p.bookings) setBookings(p.bookings);
          if (p.onboarded) setOnboarded(true);
          if (p.joinedChallenges) setJoinedChallenges(p.joinedChallenges);
          if (p.likedPosts) setLikedPosts(p.likedPosts);
          if (p.checkin && p.checkin.date === baseHistory[baseHistory.length - 1].date) {
            setCheckin(p.checkin);
          }
          if (p.completedPlan?.length) {
            setPlan((prev) =>
              prev.map((a) => ({ ...a, done: p.completedPlan.includes(a.id) })),
            );
          }
        } catch {
          // ignore corrupt cache — keep defaults
        }
      })
      .finally(() => setHydrated(true));
  }, []);

  const persist = useCallback(
    (patch: Partial<Persisted>) => {
      const data: Persisted = {
        profile,
        consents,
        sources,
        completedPlan: plan.filter((a) => a.done).map((a) => a.id),
        cart,
        bookings,
        onboarded,
        joinedChallenges,
        likedPosts,
        checkin,
        ...patch,
      };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
    },
    [profile, consents, sources, plan, cart, bookings, onboarded, joinedChallenges, likedPosts, checkin],
  );

  const submitCheckin = useCallback(
    (c: Omit<DailyCheckin, "at" | "date">) => {
      const next: DailyCheckin = {
        ...c,
        date: baseHistory[baseHistory.length - 1].date,
        at: Date.now(),
      };
      setCheckin(next);
      persist({ checkin: next });
    },
    [persist, baseHistory],
  );

  const clearCheckin = useCallback(() => {
    setCheckin(null);
    persist({ checkin: null });
  }, [persist]);

  const togglePlanAction = useCallback(
    (id: string) => {
      setPlan((prev) => {
        const next = prev.map((a) =>
          a.id === id ? { ...a, done: !a.done } : a,
        );
        persist({ completedPlan: next.filter((a) => a.done).map((a) => a.id) });
        return next;
      });
    },
    [persist],
  );

  const toggleConsent = useCallback(
    (id: string) => {
      setConsents((prev) => {
        const next = prev.map((c) =>
          c.id === id ? { ...c, enabled: !c.enabled } : c,
        );
        persist({ consents: next });
        return next;
      });
    },
    [persist],
  );

  const toggleSource = useCallback(
    (id: string) => {
      setSources((prev) => {
        const next = prev.map((s) =>
          s.id === id
            ? {
                ...s,
                connected: !s.connected,
                lastSync: !s.connected ? "gerade eben" : s.lastSync,
              }
            : s,
        );
        persist({ sources: next });
        return next;
      });
    },
    [persist],
  );

  const addCoachMessage = useCallback((m: CoachMessage) => {
    setCoachMessages((prev) => [...prev, m]);
  }, []);

  const clearCoach = useCallback(() => setCoachMessages([]), []);

  const addToCart = useCallback(
    (id: string) => {
      setCart((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        persist({ cart: next });
        return next;
      });
    },
    [persist],
  );

  const addBooking = useCallback(
    (partner: string, slot: string) => {
      setBookings((prev) => {
        const next = [
          ...prev,
          { id: Date.now().toString(), partner, slot },
        ];
        persist({ bookings: next });
        return next;
      });
    },
    [persist],
  );

  const updateProfile = useCallback(
    (p: Partial<UserProfile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...p };
        persist({ profile: next });
        return next;
      });
    },
    [persist],
  );

  const completeOnboarding = useCallback(
    (p: Partial<UserProfile>) => {
      setOnboarded(true);
      setProfile((prev) => {
        const next = { ...prev, ...p };
        persist({ profile: next, onboarded: true });
        return next;
      });
    },
    [persist],
  );

  const resetOnboarding = useCallback(() => {
    setOnboarded(false);
    persist({ onboarded: false });
  }, [persist]);

  const toggleChallenge = useCallback(
    (id: string) => {
      setJoinedChallenges((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ joinedChallenges: next });
        return next;
      });
    },
    [persist],
  );

  const toggleLike = useCallback(
    (id: string) => {
      setLikedPosts((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ likedPosts: next });
        return next;
      });
    },
    [persist],
  );

  const reseed = useCallback(() => {
    setPlan(buildDailyPlan(score));
    setCoachMessages([]);
    setCart([]);
    setBookings([]);
    setCheckin(null);
    persist({ completedPlan: [], cart: [], bookings: [], checkin: null });
  }, [score, persist]);

  const value: FoodLoopState = {
    profile,
    history,
    today,
    score,
    recommendations,
    plan,
    consents,
    sources,
    audit,
    coachMessages,
    cart,
    bookings,
    hydrated,
    onboarded,
    joinedChallenges,
    likedPosts,
    checkin,
    togglePlanAction,
    submitCheckin,
    clearCheckin,
    toggleConsent,
    toggleSource,
    addCoachMessage,
    clearCoach,
    addToCart,
    addBooking,
    updateProfile,
    completeOnboarding,
    resetOnboarding,
    toggleChallenge,
    toggleLike,
    reseed,
  };

  return (
    <FoodLoopContext.Provider value={value}>
      {children}
    </FoodLoopContext.Provider>
  );
}

export function useFoodLoop() {
  const ctx = useContext(FoodLoopContext);
  if (!ctx) throw new Error("useFoodLoop must be used within FoodLoopProvider");
  return ctx;
}

export { demoChallenges, demoFeed, demoPartners, demoProducts };
