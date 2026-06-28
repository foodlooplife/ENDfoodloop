// FoodLoop library providers.
//
// Screens import these facades and never touch the raw data arrays or know
// which source backs them. Today every facade is served by the deterministic
// `internal` demo source; tomorrow an `api` / `partner` / `expert` / `coach`
// source can be registered behind the same interface without touching callers.

import {
  Difficulty,
  Exercise,
  ExerciseCategory,
  FoodCategory,
  FoodItem,
  LibrarySource,
  PillarKey,
  Protocol,
} from "../types";
import { EXERCISE_LIBRARY } from "../data/exercises";
import { FOOD_LIBRARY } from "../data/foods";
import { PROTOCOL_LIBRARY } from "../data/protocols";

// ---------- generic provider shape ----------
export interface LibraryProvider<TItem, TQuery> {
  readonly source: LibrarySource;
  list(query?: TQuery): TItem[];
  get(id: string): TItem | undefined;
}

function matchSearch(haystack: string, needle?: string) {
  if (!needle) return true;
  return haystack.toLowerCase().includes(needle.trim().toLowerCase());
}

// ---------- exercises ----------
export interface ExerciseQuery {
  pillar?: PillarKey;
  category?: ExerciseCategory;
  difficulty?: Difficulty;
  equipment?: string; // "" / "none" matches bodyweight
  goalTag?: string;
  search?: string;
}

const internalExercises: LibraryProvider<Exercise, ExerciseQuery> = {
  source: "internal",
  list(q) {
    return EXERCISE_LIBRARY.filter((e) => {
      if (q?.pillar && e.pillar !== q.pillar) return false;
      if (q?.category && e.category !== q.category) return false;
      if (q?.difficulty && e.difficulty !== q.difficulty) return false;
      if (q?.goalTag && !e.goalTags.includes(q.goalTag)) return false;
      if (q?.equipment) {
        if (q.equipment === "none") {
          if (e.equipment.length > 0) return false;
        } else if (!e.equipment.includes(q.equipment)) {
          return false;
        }
      }
      if (!matchSearch(`${e.name} ${e.muscleGroups.join(" ")}`, q?.search))
        return false;
      return true;
    });
  },
  get(id) {
    return EXERCISE_LIBRARY.find((e) => e.id === id);
  },
};

// ---------- foods ----------
export interface FoodQuery {
  category?: FoodCategory;
  goalTag?: string;
  search?: string;
}

const internalFoods: LibraryProvider<FoodItem, FoodQuery> = {
  source: "internal",
  list(q) {
    return FOOD_LIBRARY.filter((f) => {
      if (q?.category && f.category !== q.category) return false;
      if (q?.goalTag && !f.goalTags.includes(q.goalTag)) return false;
      if (!matchSearch(f.name, q?.search)) return false;
      return true;
    });
  },
  get(id) {
    return FOOD_LIBRARY.find((f) => f.id === id);
  },
};

// ---------- protocols ----------
export interface ProtocolQuery {
  pillar?: PillarKey;
  goalTag?: string;
  triggerTag?: string;
  search?: string;
}

const internalProtocols: LibraryProvider<Protocol, ProtocolQuery> = {
  source: "internal",
  list(q) {
    return PROTOCOL_LIBRARY.filter((p) => {
      if (q?.pillar && p.pillar !== q.pillar) return false;
      if (q?.goalTag && !p.goalTags.includes(q.goalTag)) return false;
      if (q?.triggerTag && !p.triggerTags.includes(q.triggerTag)) return false;
      if (!matchSearch(`${p.title} ${p.summary}`, q?.search)) return false;
      return true;
    });
  },
  get(id) {
    return PROTOCOL_LIBRARY.find((p) => p.id === id);
  },
};

// ---------- swappable registry ----------
// A registry keeps the active source per catalog. Only `internal` is wired
// today; registering another source later is a one-liner and callers stay the
// same. The facades below always read the active source.
class Registry<TItem, TQuery> {
  private sources = new Map<LibrarySource, LibraryProvider<TItem, TQuery>>();
  private active: LibrarySource;
  constructor(initial: LibraryProvider<TItem, TQuery>) {
    this.sources.set(initial.source, initial);
    this.active = initial.source;
  }
  register(provider: LibraryProvider<TItem, TQuery>) {
    this.sources.set(provider.source, provider);
  }
  use(source: LibrarySource) {
    if (this.sources.has(source)) this.active = source;
  }
  current(): LibraryProvider<TItem, TQuery> {
    return this.sources.get(this.active)!;
  }
}

const exerciseRegistry = new Registry(internalExercises);
const foodRegistry = new Registry(internalFoods);
const protocolRegistry = new Registry(internalProtocols);

export const exerciseProvider = {
  list: (q?: ExerciseQuery) => exerciseRegistry.current().list(q),
  get: (id: string) => exerciseRegistry.current().get(id),
  register: (p: LibraryProvider<Exercise, ExerciseQuery>) =>
    exerciseRegistry.register(p),
  use: (s: LibrarySource) => exerciseRegistry.use(s),
};

export const foodProvider = {
  list: (q?: FoodQuery) => foodRegistry.current().list(q),
  get: (id: string) => foodRegistry.current().get(id),
  register: (p: LibraryProvider<FoodItem, FoodQuery>) =>
    foodRegistry.register(p),
  use: (s: LibrarySource) => foodRegistry.use(s),
};

export const protocolProvider = {
  list: (q?: ProtocolQuery) => protocolRegistry.current().list(q),
  get: (id: string) => protocolRegistry.current().get(id),
  register: (p: LibraryProvider<Protocol, ProtocolQuery>) =>
    protocolRegistry.register(p),
  use: (s: LibrarySource) => protocolRegistry.use(s),
};
