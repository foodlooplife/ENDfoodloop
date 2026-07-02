import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useAuth } from "@clerk/expo";
import {
  BulletList,
  Callout,
  FeatureSection,
  SegmentedTabs,
  StackedBar,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor, TargetBand } from "@/components/viz";
import { ErrorState, ProgressBar, Skeleton, tapFeedback, withAlpha } from "@/components/ui";
import { LockedFeatureCard } from "@/components/LockedFeatureCard";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { PhotoFoodLogger } from "@/components/PhotoFoodLogger";
import { StandardMealsSection } from "@/components/StandardMealsSection";
import { showToast } from "@/components/StatusToast";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { externalToFoodLog, photoToFoodLog, scaleExternalFood } from "@/lib/barcodeLog";
import {
  lookupBarcode,
  searchExternalFoods,
  sourceLabel,
  type ExternalFood,
  type PhotoFood,
} from "@/lib/nutrition";
import {
  caffeineModel,
  chronoNutrition,
  GUT_RELEVANT_TAGS,
  gutBrainInsight,
  gutHealthDeepDive,
  macroSplit,
  MEAL_LIBRARY,
  metabolismFingerprint,
  micronutrients,
  periWorkout,
  supplementIntelligence,
  FERMENTED_SOURCES,
  PREBIOTIC_SOURCES,
} from "@/lib/pillarEngines";
import {
  adaptiveFuelFrame,
  buildDayMealPlan,
  buildShoppingList,
  buildWeekMealPlan,
  dietTagFromStyle,
  foodToRecovery,
  macroTargets,
  type AdaptiveFuelFrame,
  type FoodToRecovery,
  type MealPlanOptions,
  type PlannedMeal,
} from "@/lib/fuelPlanner";
import { buildFuelExplanation, fuelIntakeBadge } from "@/lib/fuelExplanations";
import { plannedTrainingForDate } from "@/lib/periodizationEngine";
import type { PlannedTrainingDay } from "@/lib/periodizationEngine";
import { foodProvider } from "@/lib/providers";
import type {
  CustomSupplement,
  DayMetrics,
  FoodLog,
  HealthProfile,
  MealFavorite,
  PillarKey,
  ScoreResult,
  SupplementUnit,
} from "@/lib/types";
import { styles } from "./pillarStyles";
import { addDaysIso } from "./pillarUtils";

type PillarView = "plan" | "track" | "insights";

// ============================================================
// FUEL features
// ============================================================
// Feature Assignment Notes — strict tab responsibility for the Fuel pillar:
//
// Plan (future-oriented content only):
//   - LoopSuggestionCards (rendered by the parent tab, Fuel only) — MOVED from Messen:
//     proposes future shop/booking actions, not a recording action.
//   - PredictiveMealFrame — forward-looking 7-day adaptive fuel frame.
//   - MealPlanner — plans upcoming meals (day/week plans, shopping list).
//   - Supplement-Intelligenz — recommendations for what to take next.
//   - Chrono-Ernährung — recommended meal timing windows for today/tomorrow.
//   - Peri-Workout-Nutrition — what to eat around the next training session.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Stoffwechsel-Fingerprint — MOVED from Plan: explains measured TDEE/energy
//     balance from logged history; analysis, not planning.
//   - Gut-Brain-Analyse (GutBrainInsightSection) — MOVED from Plan: correlates
//     fiber history with mood/focus; pure analysis.
//   - Food-to-Recovery — MOVED from Plan: explains how today's fuel signals
//     link to recovery; explanatory, not actionable planning.
//   - Score-Treiber — weakest Fuel metrics from the existing score breakdown.
//   - Makro- & Mikronährstoff-Trends — 14-day patterns from already-logged data.
//
// Messen / Track (recording actions + today's intake summaries only):
//   - Makro-Tracker, Foto/Barcode/Search-Logging, Standardmahlzeiten (favorites),
//     HydrationTracker, CaffeineTracker, SupplementTracker, GutHealthTracker,
//     WeightTracker — all log/record actions.
//   - Makro-Aufschlüsselung & Mikronährstoffe — today's intake summaries
//     (immediate feedback on what was just recorded).
//
// Bibliothek & Verlauf: unchanged. Verlauf keeps per-entry buildFuelExplanation
// context (historical context is allowed there).
export function FuelFeatures({
  view,
  today,
  history,
  score,
}: {
  view: PillarView | "insights";
  today: DayMetrics;
  history: DayMetrics[];
  score: ScoreResult;
}) {
  const c = useColors();
  const { profile, periodizedPlan } = useFoodLoop();
  const metabolism = metabolismFingerprint(history, profile.primaryGoal);
  const fuelFrame = adaptiveFuelFrame(history, profile.primaryGoal);

  // --- forward-looking: 7-day fuel strip ---
  const [selectedOffset, setSelectedOffset] = useState(0);
  const DE_SHORT_DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const weekFuelDays = Array.from({ length: 7 }, (_, offset) => {
    const isoDate = addDaysIso(today.date, offset);
    const shortLabel =
      offset === 0
        ? "Heute"
        : offset === 1
          ? "Morgen"
          : DE_SHORT_DAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
    const planned = periodizedPlan ? plannedTrainingForDate(periodizedPlan, isoDate) : null;
    const frame =
      planned && planned.hasSession
        ? adaptiveFuelFrame(history, profile.primaryGoal, { plannedLoad: planned.load })
        : adaptiveFuelFrame(history, profile.primaryGoal);
    return { offset, isoDate, shortLabel, planned, frame };
  });
  const activeDay = weekFuelDays[selectedOffset] ?? weekFuelDays[0];
  const activeFrame = activeDay.frame;
  const activePlanDate = activeDay.isoDate;
  const micro = micronutrients(today);
  const supps = supplementIntelligence(today, micro);
  const chrono = chronoNutrition(today);
  const peri = periWorkout(today);
  const f2r = foodToRecovery(today);
  const plan = view === "plan";
  const insights = view === "insights";

  const weakPillar = (Object.keys(score.pillars) as PillarKey[]).sort(
    (a, b) => score.pillars[a].score - score.pillars[b].score,
  )[0];

  // Einblicke: score drivers + 14-day macro/micro trends — everything derived
  // from the existing score breakdown and already-logged history (no new data).
  const fuelMetricsByScore = [...score.pillars.fuel.metrics].sort((a, b) => a.score - b.score);
  const hist14 = history.slice(-14);
  const proteinSeries = hist14.map((d) => macroSplit(d).proteinG);
  const fiberSeries = hist14.map((d) => Math.round(d.fiber));
  const microLowSeries = hist14.map((d) => micronutrients(d).lowCount);

  return (
    <>
      {plan && (
      <>
      <PredictiveMealFrame
        frame={activeFrame}
        weekDays={weekFuelDays}
        selectedOffset={selectedOffset}
        onSelectOffset={setSelectedOffset}
      />

      <MealPlanner today={today} profile={profile} weakPillar={weakPillar} frame={activeFrame} planDate={activePlanDate} planDayLabel={activeDay.shortLabel} />

      <FeatureSection icon="package" title="Supplement-Intelligenz" summary={supps.length ? `${supps.length} priorisierte Empfehlungen.` : "Keine Lücken — keine Supplemente nötig."}>
        {supps.length ? (
          <View style={{ gap: 12 }}>
            {supps.map((s) => (
              <View key={s.name} style={[styles.protoRow, { borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowStart}>
                    <Text style={[styles.protoName, { color: c.ink }]}>{s.name}</Text>
                    <StatusPill label={s.evidence} tone={s.evidence === "Stark" ? "good" : "neutral"} />
                  </View>
                  <Text style={[styles.protoDetail, { color: c.secondary }]}>{s.reason}</Text>
                  <Text style={[styles.microLink, { color: c.tertiary }]}>{s.timing}</Text>
                </View>
              </View>
            ))}
            <Pressable
              onPress={() => { tapFeedback(); router.push("/(tabs)/shop" as any); }}
              style={({ pressed }) => [styles.scoreToCart, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Score-to-Cart</Text>
                <Text style={[styles.nextText, { color: "#fff" }]}>Passende Produkte im Shop ansehen</Text>
              </View>
              <Feather name="shopping-bag" size={17} color="#fff" />
            </Pressable>
          </View>
        ) : (
          <Callout icon="check" text="Deine Nährstoffabdeckung ist solide — Supplemente aktuell nicht erforderlich." />
        )}
      </FeatureSection>

      <FeatureSection icon="clock" title="Chrono-Ernährung" summary={chrono.note}>
        <View style={{ gap: 8 }}>
          {chrono.meals.map((m) => (
            <View key={m.label} style={[styles.mealSlot, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <View style={styles.rowStart}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{m.label}</Text>
                  <StatusPill label={m.status} tone={m.status === "optimal" ? "good" : m.status === "spät" ? "warn" : "neutral"} />
                </View>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{m.note}</Text>
              </View>
              <Text style={[styles.mealTime, { color: c.ink }]}>{m.time}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>

      <FeatureSection icon="zap" title="Peri-Workout-Nutrition" summary={`Angepasst an ${peri.intensityLabel.toLowerCase()}.`}>
        <View style={{ gap: 10 }}>
          {peri.items.map((it) => (
            <View key={it.phase} style={[styles.zoneRow, { borderColor: c.border, alignItems: "flex-start" }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.zoneLabel, { color: c.ink }]}>{it.title}</Text>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{it.detail}</Text>
              </View>
            </View>
          ))}
        </View>
      </FeatureSection>
      </>
      )}

      {insights && (
      <>
      {/* Score-Treiber: weakest Fuel metrics straight from the existing score breakdown */}
      <FeatureSection
        icon="bar-chart-2"
        title="Score-Treiber"
        tag="ANALYSE"
        summary={
          fuelMetricsByScore.length
            ? `Größter Hebel aktuell: ${fuelMetricsByScore[0].label}.`
            : "Keine Fuel-Metriken verfügbar."
        }
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Diese Metriken bestimmen deinen Fuel-Score heute — sortiert vom schwächsten zum stärksten Treiber. Der Score selbst wird hier nur erklärt, nie neu berechnet.
        </Text>
        <View style={{ gap: 12, marginTop: 4 }}>
          {fuelMetricsByScore.map((m) => (
            <View key={m.key}>
              <View style={styles.rowBetween}>
                <Text style={[styles.zoneLabel, { color: c.ink }]}>{m.label}</Text>
                <Text style={[styles.mealTime, { color: c.ink }]}>{m.displayValue}</Text>
              </View>
              <View style={{ marginTop: 6 }}>
                <ProgressBar value={m.score} color={c.ink} />
              </View>
              <Text style={[styles.captionText, { color: c.tertiary, marginTop: 4 }]}>{m.explanation}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>

      {/* MOVED from Plan: analysis of measured TDEE/energy balance, not planning */}
      <FeatureSection
        icon="trending-down"
        title="Stoffwechsel-Fingerprint"
        tag={metabolism.status === "ok" ? metabolism.confidence.toUpperCase() : "SAMMELT"}
        summary={metabolism.note}
        featureKey="fuel_metabolism_fingerprint"
      >
        {metabolism.status === "ok" ? (
          <View style={{ gap: 14 }}>
            <Text style={[styles.bodyText, { color: c.secondary }]}>{metabolism.detail}</Text>
            <StatGrid
              items={[
                { label: "Tagesverbrauch (TDEE)", value: `${metabolism.tdee} kcal` },
                { label: "Ø Zufuhr", value: `${metabolism.avgIntake} kcal` },
                {
                  label: "Energiebilanz",
                  value: `${metabolism.dailyBalance > 0 ? "+" : ""}${metabolism.dailyBalance} kcal`,
                },
                {
                  label: "Gewichtstrend",
                  value: `${metabolism.weeklyRateKg > 0 ? "+" : ""}${metabolism.weeklyRateKg.toString().replace(".", ",")} kg/Wo`,
                },
              ]}
            />
            <View>
              <View style={styles.rowBetween}>
                <Text style={[styles.captionText, { color: c.tertiary }]}>
                  Gewicht · letzte {metabolism.windowDays} Tage
                </Text>
                <StatusPill
                  label={metabolism.trend}
                  tone={metabolism.trend === "stabil" ? "neutral" : "good"}
                />
              </View>
              <MetricCorridor data={metabolism.weightSeries} unit="kg" precision={1} />
            </View>
            <View style={[styles.protoRow, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.nextLabel, { color: c.tertiary }]}>
                  Empfohlene Zufuhr · {metabolism.goalLabel}
                </Text>
                <Text style={[styles.nextText, { color: c.ink }]}>
                  {metabolism.recommendedIntake} kcal / Tag
                </Text>
              </View>
            </View>
            {metabolism.adapted ? (
              <Callout
                icon="alert-triangle"
                text={`Metabolische Anpassung: dein Verbrauch ist im Defizit um ${Math.abs(metabolism.adaptationPct).toString().replace(".", ",")} % gesunken. Eine Diätpause oder ein Refeed-Tag kann ihn wieder anheben.`}
              />
            ) : (
              <Callout
                icon="check"
                text="Gemessen aus deiner echten Energiebilanz (Zufuhr − Gewichtstrend), nicht über eine Formel geschätzt."
              />
            )}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={[styles.bodyText, { color: c.secondary }]}>{metabolism.detail}</Text>
            <Callout
              icon="clock"
              text={`Noch ${Math.max(0, 14 - metabolism.daysAvailable)} Tage Gewichts- & Kalorienverlauf bis zur ersten Messung.`}
            />
          </View>
        )}
      </FeatureSection>

      {/* MOVED from Plan: fiber ↔ mood/focus correlation is pure analysis */}
      <GutBrainInsightSection history={history} />

      {/* MOVED from Plan: explains today's fuel→recovery link, not actionable planning */}
      <FeatureSection icon="moon" title="Food-to-Recovery" tag="VERKNÜPFT" summary={f2r.headline}>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{f2r.detail}</Text>
        <View style={[styles.f2rRow, { borderColor: c.border }]}>
          {f2r.signals.map((s) => (
            <View key={s.label} style={styles.f2rSignal}>
              <StatusPill label={s.status === "gut" ? "gut" : s.status === "ok" ? "ok" : "achten"} tone={s.status === "gut" ? "good" : s.status === "ok" ? "neutral" : "warn"} />
              <Text style={[styles.f2rLabel, { color: c.secondary }]}>{s.label}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>

      {/* Makro- & Mikronährstoff-Trends: 14-day patterns from already-logged data */}
      <FeatureSection
        icon="trending-up"
        title="Makro- & Mikronährstoff-Trends"
        tag="14 TAGE"
        summary={`Ø Protein ${Math.round(proteinSeries.reduce((s, v) => s + v, 0) / Math.max(1, proteinSeries.length))} g · Ø Ballaststoffe ${Math.round(fiberSeries.reduce((s, v) => s + v, 0) / Math.max(1, fiberSeries.length))} g pro Tag.`}
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Muster aus deinen bereits geloggten Daten der letzten {hist14.length} Tage — keine neuen Messungen, nur dein Verlauf.
        </Text>
        <View style={{ gap: 14, marginTop: 4 }}>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Protein pro Tag</Text>
            <MetricCorridor data={proteinSeries} unit="g" />
          </View>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Ballaststoffe pro Tag</Text>
            <MetricCorridor data={fiberSeries} unit="g" />
          </View>
        </View>
        <Callout
          icon={microLowSeries[microLowSeries.length - 1] <= Math.min(...microLowSeries) ? "check" : "alert-triangle"}
          text={`Mikronährstoffe: heute ${micro.lowCount} niedrig abgedeckt (14-Tage-Spanne: ${Math.min(...microLowSeries)}–${Math.max(...microLowSeries)}). Details siehst du unter Messen → Mikronährstoffe.`}
        />
      </FeatureSection>
      </>
      )}
    </>
  );
}

// Photo-AI + barcode logging entry. Lives in the Fuel → Track "Foto-Logging"
// section and opens the existing PhotoFoodLogger (photo AI + integrated barcode
// toggle) and the standalone BarcodeScanner. Recognized items go through
// addFoodLog — exactly like FoodSearchAdd — so they flow into the Fuel log and
// the Biological Score. Degrades cleanly on web via the components' own
// fallbacks (no live viewfinder, manual entry / file picker instead).
export function PhotoBarcodeLogger({
  renderTriggers,
}: {
  /**
   * Optional custom trigger UI (used by the redesigned Fuel Track tab). Gets
   * the photo/barcode openers so the modals + scan flow stay in one place.
   */
  renderTriggers?: (open: { openPhoto: () => void; openBarcode: () => void }) => React.ReactNode;
} = {}) {
  const c = useColors();
  const { addFoodLog, mealFavorites, saveMealFavorite, removeMealFavorite } = useFoodLoop();
  const { getToken } = useAuth();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoToken, setPhotoToken] = useState<string | null>(null);
  const [scanState, setScanState] = useState<"idle" | "looking" | "notfound" | "error">("idle");
  const [scanned, setScanned] = useState<ExternalFood | null>(null);

  const openPhotoLogger = useCallback(async () => {
    tapFeedback();
    const token = await getToken();
    setPhotoToken(token);
    setPhotoOpen(true);
  }, [getToken]);

  const handlePhotoLog = useCallback(
    (food: PhotoFood, photoUris: string[]) => {
      tapFeedback();
      addFoodLog({
        ...photoToFoodLog(food),
        photoUris: photoUris.length ? photoUris : undefined,
      });
    },
    [addFoodLog],
  );

  const logExternal = useCallback(
    (f: ExternalFood, source: "barcode" | "search" = "barcode", grams?: number) => {
      tapFeedback();
      addFoodLog(externalToFoodLog(f, source, grams));
    },
    [addFoodLog],
  );

  const handleScanned = useCallback(async (code: string) => {
    setScannerOpen(false);
    setScanState("looking");
    setScanned(null);
    const res = await lookupBarcode(code);
    if (res.status === "found") {
      setScanned(res.food);
      setScanState("idle");
    } else {
      setScanState(res.status === "not_found" ? "notfound" : "error");
    }
  }, []);

  const openBarcode = useCallback(() => {
    tapFeedback();
    setScanState("idle");
    setScannerOpen(true);
  }, []);

  return (
    <View style={{ gap: 10 }}>
      {renderTriggers ? (
        renderTriggers({ openPhoto: () => void openPhotoLogger(), openBarcode })
      ) : (
        <>
          <Pressable
            onPress={() => void openPhotoLogger()}
            style={({ pressed }) => [styles.photoCta, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={styles.photoCtaIcon}>
              <Feather name="camera" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.photoCtaTitle}>Mahlzeit fotografieren</Text>
              <Text style={styles.photoCtaSub}>KI-Nährstoffschätzung aus mehreren Fotos</Text>
            </View>
            <Feather name="chevron-right" size={18} color="rgba(255,255,255,0.6)" />
          </Pressable>

          <Pressable
            onPress={openBarcode}
            style={({ pressed }) => [styles.placeholderBtn, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1, alignSelf: "flex-start" }]}
          >
            <Feather name="maximize" size={14} color={c.ink} />
            <Text style={[styles.placeholderText, { color: c.ink }]}>Barcode scannen</Text>
          </Pressable>
        </>
      )}

      {scanState === "looking" ? <Callout icon="search" text="Produkt wird gesucht…" /> : null}
      {scanState === "notfound" ? <Callout icon="info" text="Produkt nicht in der Datenbank gefunden. Versuche die Textsuche unter „Lebensmittel suchen“." /> : null}
      {scanState === "error" ? (
        <ErrorState
          compact
          title="Barcode-Suche fehlgeschlagen"
          message="Server nicht erreichbar. Bitte Verbindung prüfen."
          retryLabel="Erneut scannen"
          onRetry={() => {
            setScanState("idle");
            setScannerOpen(true);
          }}
        />
      ) : null}

      {scanned ? (
        <View style={{ marginTop: 2, gap: 6 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary }]}>GESCANNTES PRODUKT</Text>
          <ExternalFoodRow
            food={scanned}
            onAdd={() => { logExternal(scanned, "barcode"); setScanned(null); }}
            starred={mealFavorites.some(
              (fav) => fav.foods.length === 1 && fav.foods[0].name === scanned.name,
            )}
            onStar={() => {
              tapFeedback();
              const alreadySaved = mealFavorites.find(
                (fav) => fav.foods.length === 1 && fav.foods[0].name === scanned.name,
              );
              if (alreadySaved) {
                removeMealFavorite(alreadySaved.id);
              } else {
                saveMealFavorite({
                  name: scanned.name,
                  mealType: "Snack",
                  foods: [{
                    name: scanned.name,
                    servings: 1,
                    protein: scanned.protein,
                    carbs: scanned.carbs,
                    fat: scanned.fat,
                    fiber: scanned.fiber,
                    calories: scanned.calories,
                  }],
                });
              }
            }}
          />
        </View>
      ) : null}

      <Modal
        visible={scannerOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setScannerOpen(false)}
      >
        <BarcodeScanner
          onClose={() => setScannerOpen(false)}
          onScanned={(code) => { void handleScanned(code); }}
        />
      </Modal>

      <Modal
        visible={photoOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setPhotoOpen(false)}
      >
        <PhotoFoodLogger
          onClose={() => setPhotoOpen(false)}
          onLog={handlePhotoLog}
          onLogBarcode={(food, grams) => logExternal(food, "barcode", grams)}
          authToken={photoToken}
        />
      </Modal>
    </View>
  );
}

// Text search of the internal FOOD_LIBRARY (foodProvider) plus real external
// foods (Open Food Facts + USDA) via the server proxy. Camera & barcode entry
// live in the "Foto-Logging" section (PhotoBarcodeLogger) — not here — so there
// is exactly one obvious camera entry point.
export function FoodSearchAdd() {
  const c = useColors();
  const { addFoodLog, foodLogs, today, mealFavorites, saveMealFavorite, removeMealFavorite, restoreMealFavorite } = useFoodLoop();
  const [search, setSearch] = useState("");
  const [external, setExternal] = useState<ExternalFood[]>([]);
  const [extLoading, setExtLoading] = useState(false);
  const [extError, setExtError] = useState(false);
  const [lastSearch, setLastSearch] = useState("");
  const [tweakFav, setTweakFav] = useState<MealFavorite | null>(null);

  const internalResults = search.trim().length
    ? foodProvider.list({ search }).slice(0, 6)
    : foodProvider.list({}).slice(0, 6);
  const loggedToday = foodLogs.filter((f) => f.date === today.date);

  // Debounced external search through the server proxy.
  const runExternalSearch = useCallback((q: string) => {
    setExtLoading(true);
    setExtError(false);
    const ctrl = new AbortController();
    const handle = setTimeout(() => {
      searchExternalFoods(q, ctrl.signal).then((items) => {
        setExternal(items);
        setExtLoading(false);
      }).catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setExtLoading(false);
        setExtError(true);
      });
    }, 450);
    return () => {
      clearTimeout(handle);
      ctrl.abort();
    };
  }, []);

  useEffect(() => {
    const q = search.trim();
    setLastSearch(q);
    if (q.length < 2) {
      setExternal([]);
      setExtLoading(false);
      setExtError(false);
      return;
    }
    return runExternalSearch(q);
  }, [search, runExternalSearch]);

  const logExternal = useCallback(
    (f: ExternalFood, source: "barcode" | "search" = "search") => {
      tapFeedback();
      addFoodLog(externalToFoodLog(f, source));
    },
    [addFoodLog],
  );

  return (
    <>
    <FeatureSection
      icon="search"
      title="Lebensmittel suchen"
      tag="LIVE-DATENBANK"
      summary="Echte Produkte & Lebensmittel per Textsuche finden — mit korrekten Makros."
    >
      {/* ── Meine Favoriten ── */}
      {mealFavorites.length > 0 && (
        <View style={{ marginBottom: 12 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary, marginBottom: 8 }]}>MEINE FAVORITEN</Text>
          <View style={{ gap: 6 }}>
            {mealFavorites.map((fav) => {
              const totals = fav.foods.reduce(
                (s, f) => ({ protein: s.protein + f.protein * f.servings, calories: s.calories + f.calories * f.servings }),
                { protein: 0, calories: 0 },
              );
              return (
                <View key={fav.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                  <Pressable
                    onPress={() => { tapFeedback(); setTweakFav(fav); }}
                    style={{ flex: 1 }}
                    hitSlop={4}
                  >
                    <Text style={[styles.loggedName, { color: c.ink }]}>{fav.name}</Text>
                    <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                      {fav.mealType} · {Math.round(totals.protein)}g P · {Math.round(totals.calories)} kcal
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      // Delete with Undo: a stray tap must never silently
                      // destroy a saved favorite. Restore is idempotent and
                      // re-inserts the EXACT same favorite (id/createdAt).
                      tapFeedback();
                      removeMealFavorite(fav.id);
                      showToast({
                        message: `${fav.name} entfernt`,
                        detail: "Favorit gelöscht — Logs bleiben erhalten",
                        icon: "trash-2",
                        action: { label: "Rückgängig", onPress: () => restoreMealFavorite(fav) },
                      });
                    }}
                    hitSlop={8}
                    accessibilityLabel={`${fav.name} aus Favoriten entfernen`}
                  >
                    <Feather name="star" size={18} color={c.ink} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Tippe ein Lebensmittel ein, um es in der Live-Datenbank zu finden. Kamera & Barcode-Scan findest du oben unter „Foto-Logging“.
      </Text>

      <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Feather name="search" size={16} color={c.tertiary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="z. B. Skyr, Haferflocken, Lachs…"
          placeholderTextColor={c.tertiary}
          style={[styles.searchInput, { color: c.ink }]}
        />
      </View>

      {extError ? (
        <ErrorState
          compact
          title="Lebensmittel-Datenbank nicht erreichbar"
          message="Server nicht erreichbar. Bitte Verbindung prüfen."
          retryLabel="Erneut suchen"
          onRetry={() => {
            if (lastSearch.length >= 2) runExternalSearch(lastSearch);
          }}
        />
      ) : null}

      <View style={{ gap: 8, marginTop: 8 }}>
        {internalResults.map((f) => {
          const isGutFood = f.goalTags.some((t) => GUT_RELEVANT_TAGS.includes(t));
          return (
          <View key={f.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[styles.loggedName, { color: c.ink }]}>{f.name}</Text>
                {isGutFood && (
                  <View style={{ backgroundColor: c.ink, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 9, color: "#fff" }}>DARM</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                {f.servingLabel} · {f.protein}g P · {f.fiber}g Ballast. · {f.calories} kcal
              </Text>
            </View>
            <Pressable
              onPress={() => {
                tapFeedback();
                const alreadySaved = mealFavorites.some(
                  (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.id,
                );
                if (alreadySaved) {
                  const saved = mealFavorites.find(
                    (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.id,
                  );
                  if (saved) removeMealFavorite(saved.id);
                } else {
                  saveMealFavorite({
                    name: f.name,
                    mealType: "Snack",
                    foods: [{ foodItemId: f.id, name: f.name, servings: 1,
                      protein: f.protein, carbs: f.carbs, fat: f.fat,
                      fiber: f.fiber, calories: f.calories }],
                  });
                }
              }}
              hitSlop={8}
              style={{ paddingHorizontal: 6 }}
              accessibilityLabel="Favorit speichern / entfernen"
            >
              <Feather
                name="star"
                size={15}
                color={mealFavorites.some(
                  (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.id,
                ) ? c.ink : c.tertiary}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                tapFeedback();
                addFoodLog({
                  foodItemId: f.id,
                  name: f.name,
                  mealType: "Snack",
                  servings: 1,
                  protein: f.protein,
                  carbs: f.carbs,
                  fat: f.fat,
                  fiber: f.fiber,
                  calories: f.calories,
                  source: "library",
                });
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.addPill, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="plus" size={13} color="#fff" />
            </Pressable>
          </View>
        );
        })}
      </View>

      {extLoading ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          <Skeleton width="55%" height={11} />
          {Array.from({ length: 3 }).map((_, i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingVertical: 6,
              }}
            >
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="65%" height={13} />
                <Skeleton width="45%" height={10} />
              </View>
              <Skeleton width={48} height={28} radius={8} />
            </View>
          ))}
        </View>
      ) : external.length ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary }]}>AUS LEBENSMITTEL-DATENBANK</Text>
          {external.map((f) => (
            <ExternalFoodRow
              key={f.id}
              food={f}
              withPortionControls
              onAddScaled={(scaledFood, g) => {
                tapFeedback();
                addFoodLog(externalToFoodLog(scaledFood, "search", g));
              }}
              starred={mealFavorites.some(
                (fav) => fav.foods.length === 1 && fav.foods[0].name === f.name,
              )}
              onStar={() => {
                tapFeedback();
                const alreadySaved = mealFavorites.find(
                  (fav) => fav.foods.length === 1 && fav.foods[0].name === f.name,
                );
                if (alreadySaved) {
                  removeMealFavorite(alreadySaved.id);
                } else {
                  saveMealFavorite({
                    name: f.name,
                    mealType: "Snack",
                    foods: [{
                      name: f.name,
                      servings: 1,
                      protein: f.protein,
                      carbs: f.carbs,
                      fat: f.fat,
                      fiber: f.fiber,
                      calories: f.calories,
                    }],
                  });
                }
              }}
            />
          ))}
        </View>
      ) : null}

      {loggedToday.length > 0 && (
        <View style={{ marginTop: 8, gap: 6 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary, marginBottom: 2 }]}>HEUTE GELOGGT</Text>
          {loggedToday.map((f) => {
            const isSingleFavSaved = mealFavorites.some(
              (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.foodItemId && fav.foods[0].name === f.name,
            );
            return (
              <View key={f.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.loggedName, { color: c.ink }]} numberOfLines={1}>{f.name}</Text>
                  <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                    {f.mealType} · {f.protein}g P · {f.calories} kcal
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    if (isSingleFavSaved) {
                      const saved = mealFavorites.find(
                        (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.foodItemId && fav.foods[0].name === f.name,
                      );
                      if (saved) removeMealFavorite(saved.id);
                    } else {
                      saveMealFavorite({
                        name: f.name,
                        mealType: f.mealType,
                        foods: [{
                          foodItemId: f.foodItemId,
                          name: f.name,
                          servings: f.servings,
                          protein: f.protein,
                          carbs: f.carbs,
                          fat: f.fat,
                          fiber: f.fiber,
                          calories: f.calories,
                        }],
                      });
                    }
                  }}
                  hitSlop={8}
                  accessibilityLabel={isSingleFavSaved ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
                  style={{ paddingHorizontal: 6 }}
                >
                  <Feather name="star" size={16} color={isSingleFavSaved ? c.ink : c.tertiary} />
                </Pressable>
              </View>
            );
          })}
          <Callout icon="zap" text={`${loggedToday.length} Lebensmittel heute geloggt · +${loggedToday.reduce((s, f) => s + f.protein, 0)}g Protein — im Score verrechnet.`} />
        </View>
      )}
    </FeatureSection>
    <FavoriteTweakSheet
      visible={tweakFav !== null}
      favorite={tweakFav}
      onClose={() => setTweakFav(null)}
    />
    </>
  );
}

// Gram bounds for search-result portion controls (mirrors the barcode flow).
const SEARCH_MIN_G = 1;
const SEARCH_MAX_G = 2000;

/**
 * A single real food/product result row (external source).
 *
 * Simple variant (default): compact row with source + Nutri-Score badge and
 * an add button — used for barcode scan results.
 *
 * Full variant (withPortionControls=true): shows the product photo, a permanent
 * "Werte pro 100 g" badge, gram-scaled macros, and the same three-way
 * Portion / Gramm / Stück controls as the barcode review card. Logging always
 * stores absolute grams + computed macros — never a raw multiplier.
 */
function ExternalFoodRow({
  food,
  onAdd,
  onAddScaled,
  starred = false,
  onStar,
  withPortionControls = false,
}: {
  food: ExternalFood;
  onAdd?: () => void;
  /** Called instead of onAdd when withPortionControls=true. */
  onAddScaled?: (food: ExternalFood, grams: number) => void;
  starred?: boolean;
  onStar?: () => void;
  withPortionControls?: boolean;
}) {
  const c = useColors();

  // Portion-control state — only active when withPortionControls is true.
  const [grams, setGramsRaw] = useState(100);
  const [portionMode, setPortionMode] = useState<"multiplier" | "gram" | "quickselect">("multiplier");
  const [gramInput, setGramInput] = useState("100");
  const [imageError, setImageError] = useState(false);
  const [logged, setLogged] = useState(false);

  const commitGrams = (g: number) => {
    const clamped = Math.min(SEARCH_MAX_G, Math.max(SEARCH_MIN_G, Math.round(g)));
    setGramsRaw(clamped);
    setGramInput(String(clamped));
  };

  const units = food.servingUnits ?? [];
  const hasUnits = units.length > 0;
  const showImage = withPortionControls && !!food.imageUrl && !imageError;
  const scaled = scaleExternalFood(food, grams / 100);

  if (withPortionControls) {
    const tabs: { key: "multiplier" | "gram" | "quickselect"; label: string }[] = [
      { key: "multiplier", label: "Portion" },
      { key: "gram", label: "Gramm" },
      ...(hasUnits ? [{ key: "quickselect" as const, label: "Stück" }] : []),
    ];

    return (
      <View style={[styles.extCard, { backgroundColor: c.surfaceSunken, borderColor: c.border, opacity: logged ? 0.6 : 1 }]}>
        {/* Top row: image + info + log button */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          {showImage ? (
            <Image
              source={{ uri: food.imageUrl }}
              onError={() => setImageError(true)}
              style={[styles.extThumb, { borderColor: c.border, backgroundColor: c.surface }]}
              resizeMode="cover"
            />
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={[styles.loggedName, { color: c.ink }]} numberOfLines={2}>
              {food.name}{food.brand ? ` · ${food.brand}` : ""}
            </Text>
            <View style={[styles.extBadgeRow, { marginTop: 4 }]}>
              <View style={[styles.extBadge, { borderColor: c.border }]}>
                <Text style={[styles.extBadgeText, { color: c.tertiary }]}>Werte pro 100 g</Text>
              </View>
              {food.nutriScore ? (
                <View style={[styles.extBadge, { borderColor: c.border }]}>
                  <Text style={[styles.extBadgeText, { color: c.tertiary }]}>
                    Nutri-Score {food.nutriScore.toUpperCase()}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.loggedMacros, { color: c.tertiary, marginTop: 4 }]}>
              {scaled.calories} kcal · {scaled.protein}g P · {scaled.carbs}g K · {scaled.fat}g F
              {scaled.fiber > 0 ? ` · ${scaled.fiber}g Ballast.` : ""}
            </Text>
            <Text style={[styles.loggedMacros, { color: c.secondary, marginTop: 1 }]}>
              für {grams} g
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {onStar && !logged ? (
              <Pressable
                onPress={() => { tapFeedback(); onStar(); }}
                hitSlop={8}
                accessibilityLabel={starred ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
              >
                <Feather name="star" size={16} color={starred ? c.ink : c.tertiary} />
              </Pressable>
            ) : null}
            {logged ? (
              <View style={[styles.addPill, { backgroundColor: c.ink }]}>
                <Feather name="check" size={13} color="#fff" />
              </View>
            ) : (
              <Pressable
                onPress={() => {
                  tapFeedback();
                  onAddScaled?.(scaled, grams);
                  setLogged(true);
                }}
                hitSlop={8}
                style={({ pressed }) => [styles.addPill, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Lebensmittel hinzufügen"
              >
                <Feather name="plus" size={13} color="#fff" />
              </Pressable>
            )}
          </View>
        </View>

        {/* Portion controls (hidden once logged) */}
        {!logged && (
          <View style={[styles.extPortionWrap, { borderTopColor: c.border }]}>
            {/* Mode tabs */}
            <View style={[styles.extSegRow, { borderColor: c.border }]}>
              {tabs.map((t) => {
                const active = portionMode === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => { tapFeedback(); setPortionMode(t.key); }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.extSeg, active && { backgroundColor: c.ink }]}
                  >
                    <Text style={[styles.extSegText, { color: active ? "#fff" : c.secondary }]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Quick-select chips (Stück) */}
            {portionMode === "quickselect" && hasUnits ? (
              <View style={styles.extChipRow}>
                {units.map((u) => {
                  const active = grams === u.grams;
                  return (
                    <Pressable
                      key={u.label}
                      onPress={() => { tapFeedback(); commitGrams(u.grams); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.extChip,
                        {
                          borderColor: active ? c.ink : c.border,
                          backgroundColor: active ? c.ink : "transparent",
                        },
                      ]}
                    >
                      <Text style={[styles.extChipText, { color: active ? "#fff" : c.ink }]}>{u.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : portionMode === "gram" ? (
              /* Gram input stepper */
              <View style={styles.extStepper}>
                <Pressable
                  onPress={() => { tapFeedback(); commitGrams(grams - 10); }}
                  disabled={grams <= SEARCH_MIN_G}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams <= SEARCH_MIN_G ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="minus" size={16} color={c.ink} />
                </Pressable>
                <View style={[styles.extGramBox, { borderColor: c.border }]}>
                  <TextInput
                    value={gramInput}
                    onChangeText={(t) => {
                      const cleaned = t.replace(/[^\d]/g, "").slice(0, 4);
                      setGramInput(cleaned);
                      const n = parseInt(cleaned, 10);
                      if (Number.isFinite(n) && n >= SEARCH_MIN_G) setGramsRaw(Math.min(SEARCH_MAX_G, n));
                    }}
                    onBlur={() => {
                      const n = parseInt(gramInput, 10);
                      if (!Number.isFinite(n) || n < SEARCH_MIN_G) setGramInput(String(grams));
                      else commitGrams(n);
                    }}
                    keyboardType="number-pad"
                    style={[styles.extGramInput, { color: c.ink }]}
                    returnKeyType="done"
                    maxLength={4}
                    accessibilityLabel="Gramm eingeben"
                  />
                  <Text style={[styles.extGramUnit, { color: c.tertiary }]}>g</Text>
                </View>
                <Pressable
                  onPress={() => { tapFeedback(); commitGrams(grams + 10); }}
                  disabled={grams >= SEARCH_MAX_G}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams >= SEARCH_MAX_G ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="plus" size={16} color={c.ink} />
                </Pressable>
              </View>
            ) : (
              /* Multiplier stepper (default) */
              <View style={styles.extStepper}>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    const next = Math.max(0.25, Math.round((grams / 100 - 0.25) * 100) / 100);
                    commitGrams(next * 100);
                  }}
                  disabled={grams <= 25}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams <= 25 ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="minus" size={16} color={c.ink} />
                </Pressable>
                <Text style={[styles.extStepValue, { color: c.ink }]}>
                  {(grams / 100).toFixed(2).replace(/\.?0+$/, "")}×
                </Text>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    const next = Math.min(10, Math.round((grams / 100 + 0.25) * 100) / 100);
                    commitGrams(next * 100);
                  }}
                  disabled={grams >= 1000}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams >= 1000 ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="plus" size={16} color={c.ink} />
                </Pressable>
              </View>
            )}
          </View>
        )}
      </View>
    );
  }

  // ── Simple row variant (barcode scan result, etc.) ────────────────────────
  return (
    <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.loggedName, { color: c.ink }]} numberOfLines={1}>
          {food.name}{food.brand ? ` · ${food.brand}` : ""}
        </Text>
        <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
          {food.servingLabel} · {food.protein}g P · {food.fiber}g Ballast. · {food.calories} kcal
        </Text>
        <View style={styles.extBadgeRow}>
          <View style={[styles.extBadge, { borderColor: c.border }]}>
            <Text style={[styles.extBadgeText, { color: c.tertiary }]}>{sourceLabel(food.source)}</Text>
          </View>
          {food.nutriScore ? (
            <View style={[styles.extBadge, { borderColor: c.border }]}>
              <Text style={[styles.extBadgeText, { color: c.tertiary }]}>
                Nutri-Score {food.nutriScore.toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {onStar ? (
        <Pressable
          onPress={() => { tapFeedback(); onStar(); }}
          hitSlop={8}
          style={{ paddingHorizontal: 6 }}
          accessibilityLabel={starred ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
        >
          <Feather name="star" size={16} color={starred ? c.ink : c.tertiary} />
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => { tapFeedback(); onAdd?.(); }}
        hitSlop={8}
        style={({ pressed }) => [styles.addPill, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Lebensmittel hinzufügen"
      >
        <Feather name="plus" size={13} color="#fff" />
      </Pressable>
    </View>
  );
}

const HYDRATION_STEPS = [
  { label: "Glas (0,25 L)", amount: 0.25 },
  { label: "Flasche (0,5 L)", amount: 0.5 },
];

function WeightTracker({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { weightLogs, logWeight, removeWeightLog } = useFoodLoop();
  const [input, setInput] = useState("");
  const todayLog = weightLogs.find((w) => w.date === today.date);
  const recentLogs = weightLogs
    .filter((w) => w.date !== today.date)
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);

  const displayKg = todayLog?.kg ?? today.weightKg;
  const summary = displayKg != null
    ? `${displayKg.toFixed(1)} kg heute` + (todayLog ? " · eingetragen" : " · aus Messung")
    : "Noch kein Wert für heute";

  const handleSave = () => {
    const val = parseFloat(input.replace(",", "."));
    if (!isNaN(val) && val > 20 && val < 300) {
      tapFeedback();
      logWeight(Math.round(val * 10) / 10);
      setInput("");
    }
  };

  return (
    <FeatureSection
      icon="trending-up"
      title="Körpergewicht"
      tag="STOFFWECHSEL"
      summary={summary}
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Tägliches Gewicht fließt in den Stoffwechsel-Fingerprint (TDEE aus Energiebilanz). Mindestens 14 Einträge aktivieren die vollständige Analyse.
      </Text>

      {todayLog ? (
        <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken, marginBottom: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.loggedName, { color: c.ink }]}>{todayLog.kg.toFixed(1)} kg</Text>
            <Text style={[styles.loggedMacros, { color: c.tertiary }]}>Heute eingetragen</Text>
          </View>
          <Pressable
            onPress={() => { tapFeedback(); removeWeightLog(todayLog.id); }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Gewichtseintrag entfernen"
          >
            <Feather name="x" size={17} color={c.tertiary} />
          </Pressable>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 4 }}>
        <TextInput
          style={[
            styles.weightInput,
            { borderColor: c.borderStrong, color: c.ink, backgroundColor: c.surface, flex: 1 },
          ]}
          placeholder={displayKg != null ? `${displayKg.toFixed(1)}` : "z.B. 72,5"}
          placeholderTextColor={c.tertiary}
          keyboardType="decimal-pad"
          value={input}
          onChangeText={setInput}
          onSubmitEditing={handleSave}
          returnKeyType="done"
          accessibilityLabel="Gewicht in Kilogramm eingeben"
        />
        <Text style={[styles.bodyText, { color: c.secondary }]}>kg</Text>
        <Pressable
          onPress={handleSave}
          style={({ pressed }) => [
            styles.weightSaveBtn,
            { backgroundColor: c.ink, opacity: pressed ? 0.7 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Gewicht speichern"
        >
          <Text style={[styles.mealChipText, { color: c.surface }]}>Speichern</Text>
        </Pressable>
      </View>

      {recentLogs.length > 0 && (
        <View style={{ marginTop: 10, gap: 4 }}>
          <Text style={[styles.captionText, { color: c.tertiary, marginBottom: 2 }]}>Letzte Einträge</Text>
          {recentLogs.map((w) => (
            <View key={w.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.secondary, flex: 1 }]}>{w.date}</Text>
              <Text style={[styles.loggedName, { color: c.ink }]}>{w.kg.toFixed(1)} kg</Text>
              <Pressable onPress={() => { tapFeedback(); removeWeightLog(w.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Eintrag entfernen">
                <Feather name="x" size={15} color={c.tertiary} style={{ marginLeft: 10 }} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </FeatureSection>
  );
}

function HydrationTracker({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake, healthProfile } = useFoodLoop();
  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "hydration");
  const waterGoalL = healthProfile.nutrition.waterGoalL > 0 ? healthProfile.nutrition.waterGoalL : 2.5;
  const pct = Math.min(100, Math.round((today.hydration / waterGoalL) * 100));

  return (
    <FeatureSection
      icon="droplet"
      title="Hydration"
      tag="LIVE"
      summary={`${today.hydration.toFixed(1)} / ${waterGoalL.toFixed(1).replace(".", ",")} L · ${pct}%`}
    >
      <View style={{ marginBottom: 12 }}>
        <ProgressBar value={pct} color={c.g1} />
      </View>
      <View style={styles.mealChips}>
        {HYDRATION_STEPS.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => { tapFeedback(); addFuelIntake({ kind: "hydration", label: s.label, amount: s.amount }); }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      {todays.length ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {todays.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>{i.label}</Text>
              <Pressable onPress={() => { tapFeedback(); removeFuelIntake(i.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i.label} entfernen`}>
                <Feather name="x" size={17} color={c.tertiary} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </FeatureSection>
  );
}

const CAFFEINE_SOURCES = [
  { label: "Kaffee", mg: 95 },
  { label: "Espresso", mg: 63 },
  { label: "Grüntee", mg: 30 },
];

function CaffeineTracker({ today, recoverScore }: { today: DayMetrics; recoverScore: number }) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake } = useFoodLoop();
  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "caffeine");
  const totalMg = todays.reduce((s, i) => s + i.amount, 0);
  const caf = caffeineModel(today, recoverScore);

  return (
    <FeatureSection
      icon="coffee"
      title="Koffein"
      tag="RECOVER-LINK"
      summary={`${totalMg} mg heute · Cutoff ${caf.cutoff} Uhr`}
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>{caf.note}</Text>
      <View style={styles.mealChips}>
        {CAFFEINE_SOURCES.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => { tapFeedback(); addFuelIntake({ kind: "caffeine", label: s.label, amount: s.mg }); }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label} · {s.mg} mg</Text>
          </Pressable>
        ))}
      </View>
      {todays.length ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {todays.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>{i.label} · {i.amount} mg</Text>
              <Pressable onPress={() => { tapFeedback(); removeFuelIntake(i.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i.label} entfernen`}>
                <Feather name="x" size={17} color={c.tertiary} />
              </Pressable>
            </View>
          ))}
          <Callout icon="moon" text={`Koffein wirkt auf Recover, nicht direkt auf den Fuel-Score. Letzte Tasse bis ${caf.cutoff} Uhr für ungestörten Tiefschlaf.`} />
        </View>
      ) : null}
    </FeatureSection>
  );
}

// ============================================================
// SupplementTracker — Supplement-Protokoll with a personal stack.
// When the user has defined own supplements (userSupplements), the checklist
// shows THEIR stack (name + Tagesziel + optionales Timing) and the adherence
// is taken/total — computed centrally in FoodLoopContext via
// customSupplementAdherence, date-gated so it resets automatically at
// midnight. Without an own stack the AI recommendations (or generic defaults)
// remain the checklist. Long-press on an own supplement opens Bearbeiten/
// Löschen; the "+"-row opens the add sheet. One tap = full daily dose.
// ============================================================

const SUPPLEMENT_UNITS: SupplementUnit[] = ["g", "mg", "ml", "IU", "Kapsel"];

function formatSupplementTarget(s: CustomSupplement): string {
  const amount = Number.isInteger(s.targetAmount)
    ? String(s.targetAmount)
    : String(Math.round(s.targetAmount * 100) / 100);
  return `${amount} ${s.unit}${s.timing ? ` · ${s.timing}` : ""}`;
}

function SupplementFormSheet({
  visible,
  editing,
  onSave,
  onClose,
}: {
  visible: boolean;
  editing: CustomSupplement | null;
  onSave: (s: Omit<CustomSupplement, "id">) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<SupplementUnit>("mg");
  const [timing, setTiming] = useState("");

  // Re-seed the form whenever the sheet opens (add = empty, edit = prefilled).
  useEffect(() => {
    if (visible) {
      setName(editing?.name ?? "");
      setAmount(editing ? String(editing.targetAmount) : "");
      setUnit(editing?.unit ?? "mg");
      setTiming(editing?.timing ?? "");
    }
  }, [visible, editing]);

  const handleSave = () => {
    const trimmed = name.trim();
    const parsed = parseFloat(amount.replace(",", "."));
    if (!trimmed) {
      showToast({ message: "Bitte einen Namen eingeben", icon: "alert-circle" });
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      showToast({ message: "Bitte eine gültige Menge eingeben", icon: "alert-circle" });
      return;
    }
    const t = timing.trim();
    onSave({
      name: trimmed,
      targetAmount: Math.round(parsed * 100) / 100,
      unit,
      ...(t ? { timing: t } : {}),
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 }}>
          <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
          <View style={[styles.sheetHeader, { borderBottomColor: c.border, paddingHorizontal: 0, marginBottom: 20 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>
              {editing ? "Supplement bearbeiten" : "Supplement hinzufügen"}
            </Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          <View style={{ gap: 16 }}>
            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Name</Text>
              <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="z. B. Kreatin Monohydrat"
                  placeholderTextColor={c.tertiary}
                  style={[styles.searchInput, { color: c.ink }]}
                />
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Tagesdosis</Text>
              <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="z. B. 5"
                  placeholderTextColor={c.tertiary}
                  style={[styles.searchInput, { color: c.ink }]}
                />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>{unit}</Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                {SUPPLEMENT_UNITS.map((u) => {
                  const active = u === unit;
                  return (
                    <Pressable
                      key={u}
                      onPress={() => { tapFeedback(); setUnit(u); }}
                      accessibilityRole="button"
                      accessibilityLabel={`Einheit ${u}`}
                      style={({ pressed }) => ({
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? c.ink : c.border,
                        backgroundColor: active ? c.ink : "transparent",
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: active ? c.primaryForeground : c.secondary }}>{u}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Timing (optional)</Text>
              <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
                <TextInput
                  value={timing}
                  onChangeText={setTiming}
                  placeholder="z. B. morgens, zum Training"
                  placeholderTextColor={c.tertiary}
                  style={[styles.searchInput, { color: c.ink }]}
                />
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => { tapFeedback(); handleSave(); }}
            style={({ pressed }) => ({
              backgroundColor: c.ink,
              borderRadius: 14,
              paddingVertical: 15,
              alignItems: "center" as const,
              marginTop: 24,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.primaryForeground }}>
              {editing ? "Speichern" : "Hinzufügen"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SupplementTracker({
  today,
  supps,
}: {
  today: DayMetrics;
  supps: { name: string; timing: string }[];
}) {
  const c = useColors();
  const {
    fuelIntakes,
    addFuelIntake,
    removeFuelIntake,
    userSupplements,
    addUserSupplement,
    updateUserSupplement,
    removeUserSupplement,
  } = useFoodLoop();
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<CustomSupplement | null>(null);
  const [menuFor, setMenuFor] = useState<CustomSupplement | null>(null);

  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "supplement");
  const hasOwnStack = userSupplements.length > 0;

  type Row = { key: string; name: string; detail?: string; custom?: CustomSupplement };
  const rows: Row[] = hasOwnStack
    ? userSupplements.map((s) => ({ key: s.id, name: s.name, detail: formatSupplementTarget(s), custom: s }))
    : supps.length
      ? supps.map((s) => ({ key: s.name, name: s.name, detail: s.timing }))
      : ["Vitamin D3 + K2", "Omega-3", "Magnesium"].map((name) => ({ key: name, name }));

  const perItem = Math.round((1 / rows.length) * 100) / 100;
  const takenNames = new Set(todays.map((i) => i.label));
  const takenCount = rows.filter((r) => takenNames.has(r.name)).length;
  const pct = Math.min(100, Math.round(today.supplementAdherence * 100));

  const closeForm = () => { setFormVisible(false); setEditing(null); };

  return (
    <FeatureSection
      icon="check-circle"
      title="Supplement-Protokoll"
      tag={hasOwnStack ? "EIGENER STACK" : "LIVE"}
      summary={`${takenCount}/${rows.length} genommen · Adhärenz ${pct}%`}
    >
      <View style={{ marginBottom: 12 }}>
        <ProgressBar value={pct} color={c.g1} />
      </View>
      <View style={{ gap: 8 }}>
        {rows.map((row) => {
          const taken = takenNames.has(row.name);
          const entry = todays.find((i) => i.label === row.name);
          return (
            <Pressable
              key={row.key}
              onPress={() => {
                tapFeedback();
                if (taken && entry) removeFuelIntake(entry.id);
                else addFuelIntake({ kind: "supplement", label: row.name, amount: perItem });
              }}
              onLongPress={row.custom ? () => { tapFeedback(); setMenuFor(row.custom!); } : undefined}
              accessibilityRole="button"
              accessibilityLabel={`${row.name} ${taken ? "abhaken rückgängig" : "abhaken"}`}
              style={({ pressed }) => [styles.suppRow, { borderColor: taken ? c.ink : c.border, backgroundColor: taken ? c.surfaceSunken : "transparent", opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.checkbox, { borderColor: taken ? c.ink : c.borderStrong, backgroundColor: taken ? c.ink : "transparent" }]}>
                {taken ? <Feather name="check" size={12} color="#fff" /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.suppName, { color: c.ink }]}>{row.name}</Text>
                {row.detail ? (
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, marginTop: 1 }}>{row.detail}</Text>
                ) : null}
              </View>
              {row.custom ? <Feather name="more-horizontal" size={16} color={c.tertiary} /> : null}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => { tapFeedback(); setEditing(null); setFormVisible(true); }}
          accessibilityRole="button"
          accessibilityLabel="Eigenes Supplement hinzufügen"
          style={({ pressed }) => [styles.suppRow, { borderColor: c.border, borderStyle: "dashed" as const, backgroundColor: "transparent", opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={[styles.checkbox, { borderColor: c.borderStrong, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }]}>
            <Feather name="plus" size={12} color={c.secondary} />
          </View>
          <Text style={[styles.suppName, { color: c.secondary }]}>Eigenes Supplement hinzufügen</Text>
        </Pressable>
      </View>
      <Text style={[styles.captionText, { color: c.tertiary }]}>
        {hasOwnStack
          ? "Ein Tap = Tagesdosis genommen. Adhärenz = genommen/geplant aus deinem Stack — setzt sich um Mitternacht automatisch zurück. Lange drücken zum Bearbeiten oder Löschen."
          : "Abhaken erhöht die Supplement-Adhärenz und damit den Fuel-Score live. Über die Plus-Zeile definierst du deinen eigenen Stack."}
      </Text>

      {/* Long-press action menu for own supplements (Bearbeiten / Löschen). */}
      <Modal visible={menuFor !== null} animationType="fade" transparent onRequestClose={() => setMenuFor(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={() => setMenuFor(null)} />
        <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 }}>
          <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, marginBottom: 4 }}>{menuFor?.name}</Text>
          {menuFor ? (
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary, marginBottom: 16 }}>{formatSupplementTarget(menuFor)}</Text>
          ) : null}
          <View style={{ gap: 10 }}>
            <Pressable
              onPress={() => {
                tapFeedback();
                setEditing(menuFor);
                setMenuFor(null);
                setFormVisible(true);
              }}
              style={({ pressed }) => [styles.suppRow, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <Feather name="edit-2" size={16} color={c.ink} />
              <Text style={[styles.suppName, { color: c.ink }]}>Bearbeiten</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                tapFeedback();
                if (menuFor) {
                  removeUserSupplement(menuFor.id);
                  showToast({ message: `${menuFor.name} entfernt`, icon: "trash-2" });
                }
                setMenuFor(null);
              }}
              style={({ pressed }) => [styles.suppRow, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <Feather name="trash-2" size={16} color={c.ink} />
              <Text style={[styles.suppName, { color: c.ink }]}>Löschen</Text>
            </Pressable>
            <Pressable
              onPress={() => { tapFeedback(); setMenuFor(null); }}
              style={({ pressed }) => [styles.suppRow, { borderColor: c.border, justifyContent: "center" as const, opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={[styles.suppName, { color: c.secondary, flex: 0 }]}>Abbrechen</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <SupplementFormSheet
        visible={formVisible}
        editing={editing}
        onSave={(s) => {
          if (editing) {
            updateUserSupplement(editing.id, s);
            showToast({ message: `${s.name} aktualisiert`, icon: "check" });
          } else {
            addUserSupplement(s);
            showToast({ message: `${s.name} zum Stack hinzugefügt`, icon: "plus" });
          }
          closeForm();
        }}
        onClose={closeForm}
      />
    </FeatureSection>
  );
}

function GutHealthTracker({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake } = useFoodLoop();
  const todayIntakes = fuelIntakes.filter(
    (i) => i.date === today.date && (i.kind === "fermented" || i.kind === "prebiotic"),
  );
  const gut = gutHealthDeepDive(today, fuelIntakes.filter((i) => i.date === today.date));

  return (
    <FeatureSection
      icon="activity"
      title="Darmgesundheit"
      tag="GUT-BRAIN"
      summary={gut.summary}
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Ballaststoffe, fermentierte Lebensmittel und Präbiotika fördern die Gut-Brain-Achse.
        Geloggte Einträge erhöhen deinen Ballaststoff-Score live.
      </Text>

      {/* Coverage indicators */}
      <View style={{ gap: 10, marginTop: 4 }}>
        <View>
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
              Ballaststoffe
            </Text>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
              {gut.fiberG} / 30 g
            </Text>
          </View>
          <View style={{ marginTop: 4 }}>
            <ProgressBar value={Math.min(gut.fiberPct, 100)} color={c.g1} />
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
              {gut.fermentedCount}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
              Fermentiert
            </Text>
            <StatusPill
              label={gut.fermentedStatus === "aktiv" ? "aktiv" : gut.fermentedStatus === "ein" ? "ein" : "keine"}
              tone={gut.fermentedStatus === "keine" ? "warn" : "good"}
            />
          </View>
          <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
              {gut.prebioticCount}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
              Präbiotika
            </Text>
            <StatusPill
              label={gut.prebioticCount > 0 ? "erfasst" : "keine"}
              tone={gut.prebioticCount > 0 ? "good" : "warn"}
            />
          </View>
          <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
              {gut.gutScore}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
              Gut-Score
            </Text>
            <StatusPill
              label={gut.gutBand}
              tone={gut.gutBand === "optimal" || gut.gutBand === "aktiv" ? "good" : "warn"}
            />
          </View>
        </View>
      </View>

      {/* Quick-add: fermented */}
      <Text style={[styles.subLabel, { color: c.ink, marginTop: 12 }]}>Fermentierte Lebensmittel</Text>
      <View style={styles.mealChips}>
        {FERMENTED_SOURCES.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => {
              tapFeedback();
              addFuelIntake({ kind: s.kind, label: s.label, amount: 1 });
            }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Quick-add: prebiotic */}
      <Text style={[styles.subLabel, { color: c.ink, marginTop: 8 }]}>Präbiotika</Text>
      <View style={styles.mealChips}>
        {PREBIOTIC_SOURCES.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => {
              tapFeedback();
              addFuelIntake({ kind: s.kind, label: s.label, amount: 1 });
            }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Logged entries */}
      {todayIntakes.length > 0 && (
        <View style={{ gap: 6, marginTop: 4 }}>
          {todayIntakes.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>
                {i.label}
                <Text style={{ color: c.tertiary, fontFamily: "Inter_400Regular", fontSize: 11 }}>
                  {" "}·{" "}{i.kind === "fermented" ? "+2 g Ballast." : "+5 g Ballast."}
                </Text>
              </Text>
              <Pressable
                onPress={() => { tapFeedback(); removeFuelIntake(i.id); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${i.label} entfernen`}
              >
                <Feather name="x" size={17} color={c.tertiary} />
              </Pressable>
            </View>
          ))}
          <Callout icon="zap" text={gut.tip} />
        </View>
      )}

      {todayIntakes.length === 0 && (
        <Callout icon="info" text={gut.tip} />
      )}
    </FeatureSection>
  );
}

function GutBrainInsightSection({ history }: { history: DayMetrics[] }) {
  const c = useColors();
  const insight = gutBrainInsight(history);

  if (insight.status === "insufficient") {
    return (
      <FeatureSection
        icon="cpu"
        title="Gut-Brain-Analyse"
        tag="ACHSE"
        summary={insight.insight}
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Die Gut-Brain-Achse verknüpft deine Darmgesundheit mit Stimmung, Fokus und kognitiver Leistung.
          FoodLoop analysiert deine Verlaufsdaten deterministisch — keine Schätzung, nur deine eigenen Werte.
        </Text>
        <Callout icon="clock" text={insight.insight} />
      </FeatureSection>
    );
  }

  const moodDelta = insight.moodHighFiber && insight.moodLowFiber
    ? insight.moodHighFiber - insight.moodLowFiber
    : 0;
  const focusDelta = insight.focusHighFiber && insight.focusLowFiber
    ? insight.focusHighFiber - insight.focusLowFiber
    : 0;

  return (
    <FeatureSection
      icon="cpu"
      title="Gut-Brain-Analyse"
      tag={`${insight.daysAnalyzed} TAGE`}
      summary={insight.insight}
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Deterministische Korrelation deiner Ballaststoff-Zufuhr mit Stimmung & Fokus — aus deinen eigenen Verlaufsdaten.
      </Text>

      <StatGrid
        items={[
          { label: "Tage analysiert", value: `${insight.daysAnalyzed}` },
          { label: "Ballaststoff-reich", value: `${insight.highFiberDays}` },
          { label: "Konfidenz", value: insight.confidence },
        ]}
      />

      {insight.highFiberDays >= 3 && insight.lowFiberDays >= 3 && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[styles.subLabel, { color: c.ink }]}>Stimmung an Tagen mit viel vs. wenig Ballaststoffen</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, textAlign: "center" }}>
                {insight.moodHighFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                viel Ballast. (≥ 25 g)
              </Text>
            </View>
            <View style={{ justifyContent: "center", alignItems: "center" }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: moodDelta >= 0 ? c.ink : c.secondary }}>
                {moodDelta >= 0 ? "+" : ""}{moodDelta.toFixed(1).replace(".", ",")}
              </Text>
            </View>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.secondary, textAlign: "center" }}>
                {insight.moodLowFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                wenig Ballast. ({"<"} 15 g)
              </Text>
            </View>
          </View>

          <Text style={[styles.subLabel, { color: c.ink }]}>Fokus an Tagen mit viel vs. wenig Ballaststoffen</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, textAlign: "center" }}>
                {insight.focusHighFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                viel Ballast.
              </Text>
            </View>
            <View style={{ justifyContent: "center", alignItems: "center" }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: focusDelta >= 0 ? c.ink : c.secondary }}>
                {focusDelta >= 0 ? "+" : ""}{focusDelta.toFixed(1).replace(".", ",")}
              </Text>
            </View>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.secondary, textAlign: "center" }}>
                {insight.focusLowFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                wenig Ballast.
              </Text>
            </View>
          </View>
        </View>
      )}

      <Callout icon="zap" text={insight.mindLink} />

      <Pressable
        onPress={() => { tapFeedback(); router.push("/(tabs)/pillars" as any); }}
        style={({ pressed }) => [styles.inlineCta, { backgroundColor: c.surfaceSunken, borderColor: c.border, borderWidth: 1, marginTop: 4, opacity: pressed ? 0.7 : 1 }]}
      >
        <Feather name="cpu" size={14} color={c.ink} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
          Mind-Säule anzeigen
        </Text>
        <Feather name="arrow-right" size={13} color={c.secondary} />
      </Pressable>
    </FeatureSection>
  );
}

function PredictiveMealFrame({
  frame,
  weekDays,
  selectedOffset,
  onSelectOffset,
}: {
  frame: AdaptiveFuelFrame;
  weekDays: { offset: number; shortLabel: string; planned: PlannedTrainingDay | null; frame: AdaptiveFuelFrame }[];
  selectedOffset: number;
  onSelectOffset: (offset: number) => void;
}) {
  const c = useColors();
  const delta = (v: number, unit: string) =>
    v === 0 ? "" : ` (${v > 0 ? "+" : ""}${v}${unit})`;
  const activeDay = weekDays[selectedOffset] ?? weekDays[0];
  const planned = activeDay?.planned ?? null;
  return (
    <FeatureSection
      icon="calendar"
      title="Vorausschauende Mahlzeitenplanung"
      tag="ADAPTIV"
      summary={frame.summary}
    >
      <View style={{ gap: 14 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
        >
          {weekDays.map((d) => {
            const isSelected = d.offset === selectedOffset;
            const hasSession = d.planned?.hasSession ?? false;
            return (
              <Pressable
                key={d.offset}
                onPress={() => { tapFeedback(); onSelectOffset(d.offset); }}
                style={({ pressed }) => [
                  styles.dayChip,
                  {
                    backgroundColor: isSelected ? c.ink : c.surfaceSunken,
                    borderColor: isSelected ? c.ink : c.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.dayChipLabel, { color: isSelected ? "#fff" : c.secondary }]}>
                  {d.shortLabel}
                </Text>
                <Feather
                  name={hasSession ? "activity" : "moon"}
                  size={11}
                  color={isSelected ? "#fff" : c.tertiary}
                />
              </Pressable>
            );
          })}
        </ScrollView>

        {planned ? (
          <View style={[styles.protoRow, { borderColor: c.border }]}>
            <Feather
              name={planned.hasSession ? "activity" : "moon"}
              size={16}
              color={c.ink}
              style={{ marginRight: 10, marginTop: 1 }}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.protoName, { color: c.ink }]}>
                {activeDay.shortLabel} geplant: {planned.title}
              </Text>
              <Text style={[styles.protoDetail, { color: c.secondary }]}>
                {planned.hasSession
                  ? `${planned.intensityLabel} · geschätzte Last ${planned.load} — der Tagesrahmen unten ist darauf ausgerichtet.`
                  : "Kein Training im Plan — leichterer Tagesrahmen unten."}
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={[styles.bodyText, { color: c.secondary }]}>{frame.headline}</Text>

        <View style={styles.f2rRow}>
          <View style={styles.f2rSignal}>
            <StatusPill label={frame.intensityLabel} tone={frame.plannedLoad >= 70 ? "good" : "neutral"} />
            <Text style={[styles.f2rLabel, { color: c.secondary }]}>Last {frame.plannedLoad}</Text>
          </View>
          <View style={styles.f2rSignal}>
            <StatusPill
              label={`Erholung ${frame.recoveryBand}`}
              tone={frame.recoveryBand === "gut" ? "good" : frame.recoveryBand === "niedrig" ? "warn" : "neutral"}
            />
            <Text style={[styles.f2rLabel, { color: c.secondary }]}>{frame.goalLabel}</Text>
          </View>
        </View>

        <Text style={[styles.captionText, { color: c.tertiary }]}>
          Adaptiver Tagesrahmen (Soll) · abgeleitet, verändert den Score nicht
        </Text>
        <StatGrid
          items={[
            { label: "Kalorien", value: `${frame.calorieTarget} kcal${delta(frame.calorieDelta, "")}` },
            { label: "Protein", value: `${frame.proteinTarget} g${delta(frame.proteinDelta, "")}` },
            { label: "Kohlenhydrate", value: `${frame.carbsTarget} g${delta(frame.carbsDelta, "")}` },
            { label: "Fett", value: `${frame.fatTarget} g${delta(frame.fatDelta, "")}` },
          ]}
        />

        {frame.factors.length ? (
          <View>
            <Text style={[styles.captionText, { color: c.tertiary, marginBottom: 4 }]}>
              Warum dieser Rahmen
            </Text>
            <View style={{ gap: 12 }}>
              {frame.factors.map((f) => (
                <View key={f.signal} style={[styles.protoRow, { borderColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.protoName, { color: c.ink }]}>{f.signal}</Text>
                    <Text style={[styles.protoDetail, { color: c.ink, fontWeight: "600" }]}>
                      → {f.effect}
                    </Text>
                    <Text style={[styles.protoDetail, { color: c.secondary }]}>{f.reason}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <Callout icon="clock" text={frame.timingNote} />
      </View>
    </FeatureSection>
  );
}

function MealPlanner({
  today,
  profile,
  weakPillar,
  frame,
  planDate,
  planDayLabel = "heute",
}: {
  today: DayMetrics;
  profile: { dietaryStyle: string; primaryGoal: string };
  weakPillar: PillarKey;
  frame?: AdaptiveFuelFrame;
  planDate?: string;
  planDayLabel?: string;
}) {
  const c = useColors();
  const { logMeal, addMealPlanLog, mealFavorites, removeMealFavorite, restoreMealFavorite } = useFoodLoop();

  // Delete with Undo: a stray tap on the trash icon must never silently
  // destroy a saved favorite. The toast's "Rückgängig" re-inserts the EXACT
  // same favorite (same id/createdAt); restore is idempotent.
  const deleteFavorite = (fav: MealFavorite) => {
    removeMealFavorite(fav.id);
    showToast({
      message: `${fav.name} entfernt`,
      detail: "Favorit gelöscht — Logs bleiben erhalten",
      icon: "trash-2",
      action: { label: "Rückgängig", onPress: () => restoreMealFavorite(fav) },
    });
  };
  const [mode, setMode] = useState("tag");
  const [tweakFav, setTweakFav] = React.useState<MealFavorite | null>(null);
  const dayDate = planDate ?? today.date;
  // Adopting a plan meal: keep the existing logMeal (score input) AND record a
  // MealPlanLog so the Fuel Verlauf can explain it came from the plan. The
  // MealPlanLog never feeds the score, so there is no double-count.
  const logPlanMeal = (m: PlannedMeal) => {
    addMealPlanLog({
      mealType: m.template.slot,
      name: m.template.name,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      fiber: m.fiber,
      calories: m.calories,
      planSource: "daily",
    });
  };
  const opts: MealPlanOptions = {
    diet: dietTagFromStyle(profile.dietaryStyle),
    weakPillar,
    goal: profile.primaryGoal,
    proteinBias: frame?.proteinBias,
    carbBias: frame?.carbBias,
  };
  const dayPlan = buildDayMealPlan(dayDate, opts);
  const week = buildWeekMealPlan(today.date, opts);
  const shopping = buildShoppingList(week.map((w) => w.plan));
  const normalizedLabel = (planDayLabel ?? "heute").toLowerCase();
  const dayPrefix = normalizedLabel === "heute" ? "" : `${planDayLabel} · `;

  return (
    <>
    <FeatureSection
      icon="calendar"
      title="Mahlzeitenplanung"
      tag="GENERIERT"
      summary={
        frame
          ? `${dayPrefix}${opts.diet} · auf den adaptiven Rahmen (${frame.intensityLabel.toLowerCase()}, Erholung ${frame.recoveryBand}) & ${dayPlan.protein} g Protein/Tag abgestimmt.`
          : `${dayPrefix}${opts.diet} · auf ${weakPillar} & ${dayPlan.protein} g Protein/Tag abgestimmt.`
      }
    >
      <View style={{ marginBottom: 12 }}>
        <SegmentedTabs
          tabs={[
            { key: "tag", label: "Tag" },
            { key: "woche", label: "Woche" },
            { key: "einkauf", label: "Einkauf" },
          ]}
          active={mode}
          onChange={setMode}
        />
      </View>

      {mode === "tag" && (
        <View style={{ gap: 10 }}>
          {dayPlan.meals.map((m) => (
            <PlannedMealCard key={m.template.id} meal={m} onLog={logMeal} onLogPlan={logPlanMeal} />
          ))}
          <Callout icon="zap" text={`Tagessumme: ${dayPlan.calories} kcal · ${dayPlan.protein} g Protein · ${dayPlan.fiber} g Ballaststoffe.`} />
        </View>
      )}

      {mode === "woche" && (
        <View style={{ gap: 10 }}>
          {week.map((w) => (
            <View key={w.offset} style={[styles.weekRow, { borderColor: c.border }]}>
              <View style={[styles.weekDay, { backgroundColor: c.surfaceSunken }]}>
                <Text style={[styles.weekDayText, { color: c.ink }]}>{w.dayLabel}</Text>
              </View>
              <View style={{ flex: 1 }}>
                {w.plan.meals.map((m) => (
                  <Text key={m.template.id} style={[styles.weekMeal, { color: c.secondary }]} numberOfLines={1}>
                    {m.template.slot}: {m.template.name}
                  </Text>
                ))}
                <Text style={[styles.weekTotals, { color: c.tertiary }]}>{w.plan.calories} kcal · {w.plan.protein} g P</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {mode === "einkauf" && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.bodyText, { color: c.secondary }]}>
            Aus dem Wochenplan zusammengefasst — {shopping.length} Positionen.
          </Text>
          {shopping.map((s) => (
            <View key={s.food.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.loggedName, { color: c.ink }]}>{s.food.name}</Text>
                <Text style={[styles.loggedMacros, { color: c.tertiary }]}>{s.category} · {s.food.servingLabel}</Text>
              </View>
              <View style={[styles.countPill, { borderColor: c.borderStrong }]}>
                <Text style={[styles.countPillText, { color: c.ink }]}>×{s.count}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </FeatureSection>

    <FeatureSection
      icon="star"
      title="Favoriten"
      tag="GESPEICHERT"
      summary="Eigene Mahlzeiten als Favorit speichern und mit einem Tap erneut loggen."
    >
      {mealFavorites.length ? (
        <View style={{ gap: 8 }}>
          {mealFavorites.map((fav) => {
            const p = fav.foods.reduce((s, x) => s + x.protein, 0);
            const fi = fav.foods.reduce((s, x) => s + x.fiber, 0);
            const cal = fav.foods.reduce((s, x) => s + x.calories, 0);
            return (
              <View key={fav.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.loggedName, { color: c.ink }]}>{fav.name}</Text>
                  <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                    {fav.mealType} · {fav.foods.length} Lebensmittel · {p}g P · {fi}g Ballast. · {cal} kcal
                  </Text>
                </View>
                <View style={styles.favActions}>
                  <Pressable
                    onPress={() => { tapFeedback(); setTweakFav(fav); }}
                    style={({ pressed }) => [styles.libBtn, { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
                  >
                    <Feather name="plus" size={13} color="#fff" />
                    <Text style={[styles.libBtnText, { color: "#fff" }]}>Loggen</Text>
                  </Pressable>
                  <Pressable onPress={() => { tapFeedback(); deleteFavorite(fav); }} hitSlop={8}>
                    <Feather name="trash-2" size={16} color={c.tertiary} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[styles.captionText, { color: c.tertiary }]}>
          Noch keine Favoriten. Logge eine Mahlzeit und tippe „Als Favorit“, um sie hier zu speichern.
        </Text>
      )}
    </FeatureSection>
    <FavoriteTweakSheet
      visible={tweakFav !== null}
      favorite={tweakFav}
      onClose={() => setTweakFav(null)}
    />
    </>
  );
}

function PlannedMealCard({
  meal,
  onLog,
  onLogPlan,
}: {
  meal: PlannedMeal;
  onLog: (m: { name: string; protein: number; fiber: number; calories: number }) => void;
  onLogPlan: (m: PlannedMeal) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.plannedCard, { borderColor: c.border, backgroundColor: c.surface }]}>
      <Pressable onPress={() => { tapFeedback(); setOpen((o) => !o); }} style={styles.plannedHead}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.plannedSlot, { color: c.tertiary }]}>{meal.template.slot.toUpperCase()}</Text>
          <Text style={[styles.plannedName, { color: c.ink }]}>{meal.template.name}</Text>
          <Text style={[styles.loggedMacros, { color: c.secondary }]}>
            {meal.protein}g P · {meal.carbs}g KH · {meal.fat}g F · {meal.calories} kcal
          </Text>
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={c.tertiary} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <View style={[styles.prepBox, { backgroundColor: c.surfaceSunken }]}>
            <Text style={[styles.prepLabel, { color: c.tertiary }]}>MEAL-PREP</Text>
            <Text style={[styles.protoDetail, { color: c.secondary }]}>{meal.template.prep}</Text>
          </View>
          <BulletList items={meal.template.steps} />
          <Pressable
            onPress={() => { tapFeedback(); onLog({ name: meal.template.name, protein: meal.protein, fiber: meal.fiber, calories: meal.calories }); onLogPlan(meal); }}
            style={({ pressed }) => [styles.logMealBtn, { borderColor: c.ink, opacity: pressed ? 0.7 : 1 }]}
          >
            <Feather name="plus" size={14} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>Als Mahlzeit loggen</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function CustomMealForm({
  onAdd,
}: {
  onAdd: (m: { name: string; protein: number; fiber: number; calories: number }) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [protein, setProtein] = useState("");
  const [fiber, setFiber] = useState("");
  const [calories, setCalories] = useState("");

  const parseNum = (s: string) => {
    const n = Math.round(Number(s.replace(",", ".")));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const p = parseNum(protein);
  const f = parseNum(fiber);
  const cal = parseNum(calories);
  const valid = name.trim().length > 1 && (p > 0 || f > 0 || cal > 0);

  const reset = () => {
    setName("");
    setProtein("");
    setFiber("");
    setCalories("");
    setOpen(false);
  };

  const submit = () => {
    if (!valid) return;
    tapFeedback();
    onAdd({ name: name.trim(), protein: p, fiber: f, calories: cal });
    reset();
  };

  if (!open) {
    return (
      <Pressable
        onPress={() => {
          tapFeedback();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.customAdd, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
      >
        <Feather name="edit-3" size={14} color={c.ink} />
        <Text style={[styles.mealChipText, { color: c.ink }]}>Eigene Mahlzeit eingeben</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.customForm, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Name der Mahlzeit"
        placeholderTextColor={c.tertiary}
        style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
      />
      <View style={styles.customMacroRow}>
        <View style={styles.customMacroField}>
          <Text style={[styles.customMacroLabel, { color: c.secondary }]}>Protein (g)</Text>
          <TextInput
            value={protein}
            onChangeText={setProtein}
            placeholder="0"
            placeholderTextColor={c.tertiary}
            keyboardType="number-pad"
            style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>
        <View style={styles.customMacroField}>
          <Text style={[styles.customMacroLabel, { color: c.secondary }]}>Ballast. (g)</Text>
          <TextInput
            value={fiber}
            onChangeText={setFiber}
            placeholder="0"
            placeholderTextColor={c.tertiary}
            keyboardType="number-pad"
            style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>
        <View style={styles.customMacroField}>
          <Text style={[styles.customMacroLabel, { color: c.secondary }]}>kcal</Text>
          <TextInput
            value={calories}
            onChangeText={setCalories}
            placeholder="0"
            placeholderTextColor={c.tertiary}
            keyboardType="number-pad"
            style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>
      </View>
      <View style={styles.customActions}>
        <Pressable onPress={reset} style={[styles.customCancel, { borderColor: c.borderStrong }]}>
          <Text style={[styles.mealChipText, { color: c.secondary }]}>Abbrechen</Text>
        </Pressable>
        <Pressable
          onPress={submit}
          disabled={!valid}
          style={[styles.customSubmit, { backgroundColor: valid ? c.ink : c.surface, borderColor: valid ? c.ink : c.border }]}
        >
          <Feather name="plus" size={14} color={valid ? "#fff" : c.tertiary} />
          <Text style={[styles.mealChipText, { color: valid ? "#fff" : c.tertiary }]}>Hinzufügen</Text>
        </Pressable>
      </View>
    </View>
  );
}

// NutritionGoalsSheet — "Ziele anpassen" modal for Fuel pillar
// ============================================================
export function NutritionGoalsSheet({
  visible,
  healthProfile,
  onSave,
  onClose,
}: {
  visible: boolean;
  healthProfile: HealthProfile;
  onSave: (patch: { proteinTarget: number; calorieTarget: number; waterGoalL: number }) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const [protein, setProtein] = React.useState(String(healthProfile.nutrition.proteinTarget));
  const [calories, setCalories] = React.useState(String(healthProfile.nutrition.calorieTarget));
  const [water, setWater] = React.useState(String(healthProfile.nutrition.waterGoalL));

  // Sync inputs when the profile changes externally.
  React.useEffect(() => {
    if (visible) {
      setProtein(String(healthProfile.nutrition.proteinTarget));
      setCalories(String(healthProfile.nutrition.calorieTarget));
      setWater(String(healthProfile.nutrition.waterGoalL));
    }
  }, [visible, healthProfile.nutrition.proteinTarget, healthProfile.nutrition.calorieTarget, healthProfile.nutrition.waterGoalL]);

  const handleSave = () => {
    const p = Math.max(0, Math.round(parseFloat(protein) || healthProfile.nutrition.proteinTarget));
    const cal = Math.max(0, Math.round(parseFloat(calories) || healthProfile.nutrition.calorieTarget));
    const w = Math.max(0, parseFloat(water) || healthProfile.nutrition.waterGoalL);
    onSave({ proteinTarget: p, calorieTarget: cal, waterGoalL: Math.round(w * 10) / 10 });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 }}>
        <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
        <View style={[styles.sheetHeader, { borderBottomColor: c.border, paddingHorizontal: 0, marginBottom: 20 }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>Ziele anpassen</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={20} color={c.secondary} />
          </Pressable>
        </View>

        <View style={{ gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Protein-Ziel (g / Tag)</Text>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <TextInput
                value={protein}
                onChangeText={setProtein}
                keyboardType="numeric"
                placeholder="130"
                placeholderTextColor={c.tertiary}
                style={[styles.searchInput, { color: c.ink }]}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>g</Text>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Kalorien-Ziel (kcal / Tag)</Text>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <TextInput
                value={calories}
                onChangeText={setCalories}
                keyboardType="numeric"
                placeholder="2250"
                placeholderTextColor={c.tertiary}
                style={[styles.searchInput, { color: c.ink }]}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>kcal</Text>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Hydrationsziel (L / Tag)</Text>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <TextInput
                value={water}
                onChangeText={setWater}
                keyboardType="decimal-pad"
                placeholder="2.5"
                placeholderTextColor={c.tertiary}
                style={[styles.searchInput, { color: c.ink }]}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>L</Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => { tapFeedback(); handleSave(); }}
          style={({ pressed }) => ({
            backgroundColor: c.ink,
            borderRadius: 14,
            paddingVertical: 15,
            alignItems: "center" as const,
            marginTop: 24,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.primaryForeground }}>Speichern</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

// ============================================================

// FavoriteTweakSheet — pre-filled edit sheet for re-logging a favourite.
// The original favourite is never mutated. On confirm a new FoodLog per food
// item is created (with a fresh id and today's date) via addFoodLog.
// ============================================================
const MEAL_TYPES: MealFavorite["mealType"][] = ["Frühstück", "Mittag", "Abend", "Snack"];

export function FavoriteTweakSheet({
  visible,
  favorite,
  onClose,
}: {
  visible: boolean;
  favorite: MealFavorite | null;
  onClose: () => void;
}) {
  const c = useColors();
  const { addFoodLog } = useFoodLoop();

  const [mealType, setMealType] = React.useState<MealFavorite["mealType"]>("Snack");
  const [servingsMap, setServingsMap] = React.useState<Record<number, number>>({});
  // macroOverride: per-food, per-key string overrides; undefined = use scaled value
  const [macroOverride, setMacroOverride] = React.useState<
    Record<number, { protein?: string; calories?: string; carbs?: string; fat?: string; fiber?: string }>
  >({});

  React.useEffect(() => {
    if (favorite) {
      setMealType(favorite.mealType);
      const map: Record<number, number> = {};
      favorite.foods.forEach((_, i) => { map[i] = 1; });
      setServingsMap(map);
      setMacroOverride({});
    }
  }, [favorite]);

  if (!favorite) return null;

  const scaledFoods = favorite.foods.map((food, i) => {
    const s = servingsMap[i] ?? 1;
    const base = {
      scaledServings: s,
      scaledProtein: Math.round(food.protein * food.servings * s),
      scaledCalories: Math.round(food.calories * food.servings * s),
      scaledFiber: Math.round(food.fiber * food.servings * s * 10) / 10,
      scaledCarbs: Math.round(food.carbs * food.servings * s),
      scaledFat: Math.round(food.fat * food.servings * s),
    };
    const ov = macroOverride[i] ?? {};
    return {
      ...food,
      ...base,
      scaledProtein: ov.protein !== undefined ? (parseFloat(ov.protein) || base.scaledProtein) : base.scaledProtein,
      scaledCalories: ov.calories !== undefined ? (parseFloat(ov.calories) || base.scaledCalories) : base.scaledCalories,
      scaledCarbs: ov.carbs !== undefined ? (parseFloat(ov.carbs) || base.scaledCarbs) : base.scaledCarbs,
      scaledFat: ov.fat !== undefined ? (parseFloat(ov.fat) || base.scaledFat) : base.scaledFat,
      scaledFiber: ov.fiber !== undefined ? (parseFloat(ov.fiber) || base.scaledFiber) : base.scaledFiber,
      // Keep raw string for TextInput controlled state
      ovProtein: ov.protein ?? String(base.scaledProtein),
      ovCalories: ov.calories ?? String(base.scaledCalories),
      ovCarbs: ov.carbs ?? String(base.scaledCarbs),
      ovFat: ov.fat ?? String(base.scaledFat),
      ovFiber: ov.fiber ?? String(base.scaledFiber),
    };
  });
  const totalProtein = scaledFoods.reduce((s, f) => s + Math.round(f.scaledProtein), 0);
  const totalCalories = scaledFoods.reduce((s, f) => s + Math.round(f.scaledCalories), 0);

  const setOverride = (i: number, key: "protein"|"calories"|"carbs"|"fat"|"fiber", val: string) => {
    setMacroOverride((m) => ({ ...m, [i]: { ...(m[i] ?? {}), [key]: val } }));
  };

  const handleLog = () => {
    tapFeedback();
    const now = Date.now();
    scaledFoods.forEach((food, i) => {
      addFoodLog({
        foodItemId: food.foodItemId,
        name: food.name,
        mealType,
        servings: food.scaledServings * food.servings,
        protein: Math.round(food.scaledProtein),
        carbs: Math.round(food.scaledCarbs),
        fat: Math.round(food.scaledFat),
        fiber: Math.round(food.scaledFiber * 10) / 10,
        calories: Math.round(food.scaledCalories),
        source: "favorite",
      });
      void i; void now;
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40, maxHeight: "75%" }}>
        <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
        <View style={[styles.sheetHeader, { borderBottomColor: c.border, paddingHorizontal: 0, marginBottom: 16 }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }} numberOfLines={1}>
            {favorite.name}
          </Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={20} color={c.secondary} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
          {/* Meal type selector */}
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.tertiary, marginBottom: 8, letterSpacing: 0.4 }}>MAHLZEIT-TYP</Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
            {MEAL_TYPES.map((mt) => (
              <Pressable
                key={mt}
                onPress={() => { tapFeedback(); setMealType(mt); }}
                style={({ pressed }) => ({
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: mealType === mt ? c.ink : c.border,
                  backgroundColor: mealType === mt ? c.ink : c.surface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: mealType === mt ? c.primaryForeground : c.secondary }}>
                  {mt}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Per-food servings adjuster + direct macro edit */}
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.tertiary, marginBottom: 8, letterSpacing: 0.4 }}>PORTIONEN & MAKROS</Text>
          {scaledFoods.map((food, i) => (
            <View key={i} style={{ marginBottom: 10, backgroundColor: c.surfaceSunken, borderRadius: 12, overflow: "hidden" }}>
              {/* Serving row */}
              <View style={[styles.loggedRow, { backgroundColor: "transparent" }]}>
                <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]} numberOfLines={1}>{food.name}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      setServingsMap((m) => ({ ...m, [i]: Math.max(0.5, (m[i] ?? 1) - 0.5) }));
                      setMacroOverride((m) => { const n = { ...m }; delete n[i]; return n; });
                    }}
                    hitSlop={8}
                    style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}
                  >
                    <Feather name="minus" size={12} color={c.ink} />
                  </Pressable>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink, minWidth: 24, textAlign: "center" }}>
                    {(servingsMap[i] ?? 1).toString().replace(".", ",")}x
                  </Text>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      setServingsMap((m) => ({ ...m, [i]: (m[i] ?? 1) + 0.5 }));
                      setMacroOverride((m) => { const n = { ...m }; delete n[i]; return n; });
                    }}
                    hitSlop={8}
                    style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}
                  >
                    <Feather name="plus" size={12} color={c.ink} />
                  </Pressable>
                </View>
              </View>
              {/* Macro edit row */}
              <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingBottom: 10 }}>
                {([ ["P", "protein", food.ovProtein], ["kcal", "calories", food.ovCalories],
                    ["K", "carbs", food.ovCarbs], ["F", "fat", food.ovFat], ["Bal", "fiber", food.ovFiber],
                ] as const).map(([label, key, val]) => (
                  <View key={key} style={{ flex: 1, alignItems: "center", gap: 2 }}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 9, color: c.tertiary }}>{label}</Text>
                    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 3, width: "100%", alignItems: "center" }}>
                      <TextInput
                        value={val}
                        onChangeText={(t) => setOverride(i, key as "protein"|"calories"|"carbs"|"fat"|"fiber", t)}
                        keyboardType="decimal-pad"
                        style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink, width: "100%", textAlign: "center", padding: 0 }}
                        selectTextOnFocus
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Totals + confirm */}
        <View style={{ marginTop: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
              <Text style={{ fontFamily: "Inter_700Bold", color: c.ink }}>{totalProtein}g</Text> Protein
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
              <Text style={{ fontFamily: "Inter_700Bold", color: c.ink }}>{totalCalories}</Text> kcal
            </Text>
          </View>
          <Pressable
            onPress={handleLog}
            style={({ pressed }) => ({
              backgroundColor: c.ink,
              borderRadius: 14,
              paddingVertical: 15,
              alignItems: "center" as const,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.primaryForeground }}>
              Jetzt loggen
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

