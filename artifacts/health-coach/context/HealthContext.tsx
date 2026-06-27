import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";

export interface DailyData {
  date: string;
  recovery: number;
  strain: number;
  restingHR: number;
  hrv: number;
  steps: number;
  sleepHours: number;
  sleepQuality: number;
  calories: number;
  activeMinutes: number;
  status: "optimal" | "good" | "fair" | "poor";
}

export interface WeeklyData {
  day: string;
  recovery: number;
  strain: number;
  hrv: number;
  restingHR: number;
}

export interface Insight {
  id: string;
  type: "recovery" | "sleep" | "strain" | "hr" | "hrv";
  title: string;
  body: string;
  urgency: "info" | "warning" | "positive";
  timestamp: string;
}

interface HealthContextType {
  today: DailyData;
  weekly: WeeklyData[];
  insights: Insight[];
  selectedDate: Date;
  setSelectedDate: (d: Date) => void;
  profile: { name: string; age: number; goal: string };
  updateProfile: (p: Partial<{ name: string; age: number; goal: string }>) => void;
}

const generateDayData = (date: Date, index: number): DailyData => {
  const seed = date.getDate() + index;
  const recovery = Math.max(20, Math.min(99, 55 + Math.sin(seed * 0.7) * 30 + Math.random() * 10));
  const strain = Math.max(3, Math.min(21, 8 + Math.cos(seed * 0.5) * 5 + Math.random() * 3));
  const hrv = Math.max(20, Math.min(90, 48 + Math.sin(seed * 0.3) * 20 + Math.random() * 8));
  const restingHR = Math.max(45, Math.min(80, 58 + Math.cos(seed * 0.4) * 8 + Math.random() * 4));

  let status: DailyData["status"] = "good";
  if (recovery >= 75) status = "optimal";
  else if (recovery >= 55) status = "good";
  else if (recovery >= 35) status = "fair";
  else status = "poor";

  return {
    date: date.toISOString().split("T")[0],
    recovery: Math.round(recovery),
    strain: Math.round(strain * 10) / 10,
    restingHR: Math.round(restingHR),
    hrv: Math.round(hrv),
    steps: Math.round(4000 + Math.random() * 8000),
    sleepHours: Math.round((6.5 + Math.random() * 2) * 10) / 10,
    sleepQuality: Math.round(60 + Math.random() * 35),
    calories: Math.round(1800 + Math.random() * 800),
    activeMinutes: Math.round(20 + Math.random() * 80),
    status,
  };
};

const generateWeekly = (): WeeklyData[] => {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return days.map((day, i) => ({
    day,
    recovery: Math.round(40 + Math.sin(i * 0.8) * 30 + Math.random() * 15),
    strain: Math.round(5 + Math.cos(i * 0.6) * 4 + Math.random() * 3),
    hrv: Math.round(40 + Math.sin(i * 0.5) * 20 + Math.random() * 10),
    restingHR: Math.round(55 + Math.cos(i * 0.4) * 6 + Math.random() * 4),
  }));
};

const generateInsights = (): Insight[] => [
  {
    id: "1",
    type: "recovery",
    title: "High Recovery Today",
    body: "Your body is well-recovered. It's a great day to take on a high-intensity workout or challenging activity.",
    urgency: "positive",
    timestamp: "2 hours ago",
  },
  {
    id: "2",
    type: "hrv",
    title: "HRV Trending Up",
    body: "Your HRV has been improving over the past 5 days — a sign that your nervous system is adapting well to recent training.",
    urgency: "positive",
    timestamp: "5 hours ago",
  },
  {
    id: "3",
    type: "sleep",
    title: "Sleep Consistency",
    body: "Your sleep timing varied by 1.5 hours this week. Try to go to bed within 30 minutes of the same time each night.",
    urgency: "warning",
    timestamp: "Yesterday",
  },
  {
    id: "4",
    type: "strain",
    title: "Recovery Balance",
    body: "You've accumulated high strain 3 days in a row. Consider a lighter day tomorrow to let your body adapt and rebuild.",
    urgency: "warning",
    timestamp: "Yesterday",
  },
  {
    id: "5",
    type: "hr",
    title: "Resting HR Normal",
    body: "Your resting heart rate is within your optimal range of 52–62 bpm. Keep up your current routine.",
    urgency: "info",
    timestamp: "2 days ago",
  },
];

const defaultProfile = { name: "Alex", age: 28, goal: "Performance" };

const HealthContext = createContext<HealthContextType | null>(null);

export function HealthProvider({ children }: { children: React.ReactNode }) {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [profile, setProfileState] = useState(defaultProfile);

  const today = generateDayData(selectedDate, 0);
  const weekly = generateWeekly();
  const insights = generateInsights();

  useEffect(() => {
    AsyncStorage.getItem("health_profile").then((val) => {
      if (val) setProfileState(JSON.parse(val));
    });
  }, []);

  const updateProfile = (p: Partial<typeof defaultProfile>) => {
    const updated = { ...profile, ...p };
    setProfileState(updated);
    AsyncStorage.setItem("health_profile", JSON.stringify(updated));
  };

  return (
    <HealthContext.Provider
      value={{ today, weekly, insights, selectedDate, setSelectedDate, profile, updateProfile }}
    >
      {children}
    </HealthContext.Provider>
  );
}

export function useHealth() {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error("useHealth must be used within HealthProvider");
  return ctx;
}
