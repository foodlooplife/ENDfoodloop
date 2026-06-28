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
  demoBuddies,
  demoChallenges,
  demoEvents,
  demoFeed,
  demoGroups,
  demoPartners,
  demoProducts,
  generateHistory,
} from "@/lib/demoData";
import {
  AuditEntry,
  Booking,
  CoachMessage,
  ConsentBlock,
  DailyCheckin,
  DataSource,
  DayMetrics,
  EventFeedback,
  LoggedMeal,
  MatchFeedback,
  PartnerSuggestion,
  PlanAction,
  Recommendation,
  ScoreResult,
  SessionRating,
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
  bookings: Booking[];
  sessionRatings: SessionRating[];
  partnerSuggestions: PartnerSuggestion[];
  matchFeedback: MatchFeedback[];

  hydrated: boolean;
  onboarded: boolean;
  joinedChallenges: string[];
  likedPosts: string[];
  joinedGroups: string[];
  eventRSVPs: string[];
  buddyConnections: string[];
  eventFeedback: EventFeedback[];
  checkin: DailyCheckin | null;
  loggedMeals: LoggedMeal[];

  togglePlanAction: (id: string) => void;
  submitCheckin: (c: Omit<DailyCheckin, "at" | "date">) => void;
  clearCheckin: () => void;
  logMeal: (m: Omit<LoggedMeal, "id" | "at" | "date">) => void;
  removeMeal: (id: string) => void;
  toggleConsent: (id: string) => void;
  toggleSource: (id: string) => void;
  addCoachMessage: (m: CoachMessage) => void;
  clearCoach: () => void;
  addToCart: (id: string) => void;
  addBooking: (b: Omit<Booking, "id" | "createdAt" | "rated">) => string;
  cancelBooking: (id: string) => void;
  rateSession: (r: Omit<SessionRating, "createdAt">) => void;
  suggestPartner: (s: Omit<PartnerSuggestion, "id" | "createdAt">) => void;
  sendMatchFeedback: (f: Omit<MatchFeedback, "id" | "createdAt">) => void;
  updateProfile: (p: Partial<UserProfile>) => void;
  completeOnboarding: (p: Partial<UserProfile>) => void;
  resetOnboarding: () => void;
  toggleChallenge: (id: string) => void;
  toggleLike: (id: string) => void;
  toggleGroup: (id: string) => void;
  toggleEventRSVP: (id: string) => void;
  requestBuddy: (id: string) => void;
  sendEventFeedback: (f: Omit<EventFeedback, "id" | "createdAt">) => void;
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
  bookings: Booking[];
  sessionRatings: SessionRating[];
  partnerSuggestions: PartnerSuggestion[];
  matchFeedback: MatchFeedback[];
  onboarded: boolean;
  joinedChallenges: string[];
  likedPosts: string[];
  joinedGroups: string[];
  eventRSVPs: string[];
  buddyConnections: string[];
  eventFeedback: EventFeedback[];
  checkin: DailyCheckin | null;
  loggedMeals: LoggedMeal[];
}

export function FoodLoopProvider({ children }: { children: React.ReactNode }) {
  const baseHistory = useMemo(() => generateHistory(), []);
  const [checkin, setCheckin] = useState<DailyCheckin | null>(null);
  const [loggedMeals, setLoggedMeals] = useState<LoggedMeal[]>([]);

  // Today's metrics = generated baseline, overridden by the subjective check-in
  // and augmented by meals logged today (Foto-Logging). The score is genuinely
  // recomputed from these inputs — both are daily hooks that move the
  // deterministic Biological Score.
  const today = useMemo<DayMetrics>(() => {
    const base = baseHistory[baseHistory.length - 1];
    let day: DayMetrics = base;
    // Only apply a check-in that belongs to today's date (auto-expires on rollover).
    if (checkin && checkin.date === base.date) {
      day = {
        ...day,
        subjectiveRecovery: checkin.recovery,
        soreness: checkin.soreness,
        stress: checkin.stress,
        mood: checkin.mood,
        focus: checkin.focus,
        breathworkDone: base.breathworkDone || checkin.breathwork,
      };
    }
    // Add today's logged meals to fuel (date-gated, auto-expires on rollover).
    const todays = loggedMeals.filter((m) => m.date === base.date);
    if (todays.length) {
      day = {
        ...day,
        protein: day.protein + todays.reduce((s, m) => s + m.protein, 0),
        fiber: day.fiber + todays.reduce((s, m) => s + m.fiber, 0),
        calories: day.calories + todays.reduce((s, m) => s + m.calories, 0),
      };
    }
    return day;
  }, [baseHistory, checkin, loggedMeals]);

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
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [sessionRatings, setSessionRatings] = useState<SessionRating[]>([]);
  const [partnerSuggestions, setPartnerSuggestions] = useState<
    PartnerSuggestion[]
  >([]);
  const [matchFeedback, setMatchFeedback] = useState<MatchFeedback[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [joinedChallenges, setJoinedChallenges] = useState<string[]>([]);
  const [likedPosts, setLikedPosts] = useState<string[]>([]);
  const [joinedGroups, setJoinedGroups] = useState<string[]>([]);
  const [eventRSVPs, setEventRSVPs] = useState<string[]>([]);
  const [buddyConnections, setBuddyConnections] = useState<string[]>([]);
  const [eventFeedback, setEventFeedback] = useState<EventFeedback[]>([]);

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
          if (p.sessionRatings) setSessionRatings(p.sessionRatings);
          if (p.partnerSuggestions) setPartnerSuggestions(p.partnerSuggestions);
          if (p.matchFeedback) setMatchFeedback(p.matchFeedback);
          if (p.onboarded) setOnboarded(true);
          if (p.joinedChallenges) setJoinedChallenges(p.joinedChallenges);
          if (p.likedPosts) setLikedPosts(p.likedPosts);
          if (p.joinedGroups) setJoinedGroups(p.joinedGroups);
          if (p.eventRSVPs) setEventRSVPs(p.eventRSVPs);
          if (p.buddyConnections) setBuddyConnections(p.buddyConnections);
          if (p.eventFeedback) setEventFeedback(p.eventFeedback);
          if (p.checkin && p.checkin.date === baseHistory[baseHistory.length - 1].date) {
            setCheckin(p.checkin);
          }
          if (p.loggedMeals?.length) {
            const todayISO = baseHistory[baseHistory.length - 1].date;
            setLoggedMeals(p.loggedMeals.filter((m) => m.date === todayISO));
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
        sessionRatings,
        partnerSuggestions,
        matchFeedback,
        onboarded,
        joinedChallenges,
        likedPosts,
        joinedGroups,
        eventRSVPs,
        buddyConnections,
        eventFeedback,
        checkin,
        loggedMeals,
        ...patch,
      };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
    },
    [profile, consents, sources, plan, cart, bookings, sessionRatings, partnerSuggestions, matchFeedback, onboarded, joinedChallenges, likedPosts, joinedGroups, eventRSVPs, buddyConnections, eventFeedback, checkin, loggedMeals],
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

  const logMeal = useCallback(
    (m: Omit<LoggedMeal, "id" | "at" | "date">) => {
      setLoggedMeals((prev) => {
        const next: LoggedMeal[] = [
          ...prev,
          {
            ...m,
            id: Date.now().toString(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ loggedMeals: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeMeal = useCallback(
    (id: string) => {
      setLoggedMeals((prev) => {
        const next = prev.filter((m) => m.id !== id);
        persist({ loggedMeals: next });
        return next;
      });
    },
    [persist],
  );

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
    (b: Omit<Booking, "id" | "createdAt" | "rated">) => {
      const id = Date.now().toString();
      setBookings((prev) => {
        const next = [
          ...prev,
          { ...b, id, createdAt: Date.now(), rated: false },
        ];
        persist({ bookings: next });
        return next;
      });
      return id;
    },
    [persist],
  );

  const cancelBooking = useCallback(
    (id: string) => {
      setBookings((prev) => {
        const next = prev.filter((b) => b.id !== id);
        persist({ bookings: next });
        return next;
      });
    },
    [persist],
  );

  const rateSession = useCallback(
    (r: Omit<SessionRating, "createdAt">) => {
      const rating: SessionRating = { ...r, createdAt: Date.now() };
      const nextRatings = [
        ...sessionRatings.filter((x) => x.bookingId !== r.bookingId),
        rating,
      ];
      const nextBookings = bookings.map((b) =>
        b.id === r.bookingId ? { ...b, rated: true } : b,
      );
      setSessionRatings(nextRatings);
      setBookings(nextBookings);
      persist({ sessionRatings: nextRatings, bookings: nextBookings });
    },
    [persist, sessionRatings, bookings],
  );

  const suggestPartner = useCallback(
    (s: Omit<PartnerSuggestion, "id" | "createdAt">) => {
      setPartnerSuggestions((prev) => {
        const next = [
          ...prev,
          { ...s, id: Date.now().toString(), createdAt: Date.now() },
        ];
        persist({ partnerSuggestions: next });
        return next;
      });
    },
    [persist],
  );

  const sendMatchFeedback = useCallback(
    (f: Omit<MatchFeedback, "id" | "createdAt">) => {
      setMatchFeedback((prev) => {
        const next = [
          ...prev,
          { ...f, id: Date.now().toString(), createdAt: Date.now() },
        ];
        persist({ matchFeedback: next });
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

  const toggleGroup = useCallback(
    (id: string) => {
      setJoinedGroups((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ joinedGroups: next });
        return next;
      });
    },
    [persist],
  );

  const toggleEventRSVP = useCallback(
    (id: string) => {
      setEventRSVPs((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ eventRSVPs: next });
        return next;
      });
    },
    [persist],
  );

  const requestBuddy = useCallback(
    (id: string) => {
      setBuddyConnections((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        persist({ buddyConnections: next });
        return next;
      });
    },
    [persist],
  );

  const sendEventFeedback = useCallback(
    (f: Omit<EventFeedback, "id" | "createdAt">) => {
      setEventFeedback((prev) => {
        const next = [
          ...prev.filter((x) => x.refId !== f.refId),
          { ...f, id: Date.now().toString(), createdAt: Date.now() },
        ];
        persist({ eventFeedback: next });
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
    setSessionRatings([]);
    setPartnerSuggestions([]);
    setMatchFeedback([]);
    setJoinedGroups([]);
    setEventRSVPs([]);
    setBuddyConnections([]);
    setEventFeedback([]);
    setCheckin(null);
    setLoggedMeals([]);
    persist({
      completedPlan: [],
      cart: [],
      bookings: [],
      sessionRatings: [],
      partnerSuggestions: [],
      matchFeedback: [],
      joinedGroups: [],
      eventRSVPs: [],
      buddyConnections: [],
      eventFeedback: [],
      checkin: null,
      loggedMeals: [],
    });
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
    sessionRatings,
    partnerSuggestions,
    matchFeedback,
    hydrated,
    onboarded,
    joinedChallenges,
    likedPosts,
    joinedGroups,
    eventRSVPs,
    buddyConnections,
    eventFeedback,
    checkin,
    loggedMeals,
    togglePlanAction,
    submitCheckin,
    clearCheckin,
    logMeal,
    removeMeal,
    toggleConsent,
    toggleSource,
    addCoachMessage,
    clearCoach,
    addToCart,
    addBooking,
    cancelBooking,
    rateSession,
    suggestPartner,
    sendMatchFeedback,
    updateProfile,
    completeOnboarding,
    resetOnboarding,
    toggleChallenge,
    toggleLike,
    toggleGroup,
    toggleEventRSVP,
    requestBuddy,
    sendEventFeedback,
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

export {
  demoBuddies,
  demoChallenges,
  demoEvents,
  demoFeed,
  demoGroups,
  demoPartners,
  demoProducts,
};
