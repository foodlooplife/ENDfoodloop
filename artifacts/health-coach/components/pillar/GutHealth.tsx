// Gut-health feedback loop (Fuel pillar) — shared between the Track tab
// (GutHealthTracker) and the Insights tab (GutHealthInsightCard).
//
// Everything here is informational/logging UX only: entries go through the
// existing addFuelIntake fermented/prebiotic path, the score formula is never
// touched (see lib/pillarEngines.ts gutHealthDeepDive/gutContributions).

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Callout, FeatureSection, StatusPill } from "@/components/pillars/parts";
import { ProgressBar, tapFeedback } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  GUT_CATEGORY_LABEL,
  GUT_HEALTH_WHY,
  gutCategoryToIntakeKind,
  gutSourceLabel,
} from "@/constants/gutHealthInfo";
import {
  gutBrainInsight,
  gutContributions,
  gutHealthDeepDive,
  gutRecommendation,
} from "@/lib/pillarEngines";
import type {
  DayMetrics,
  GutHealthQuickSource,
  GutSourceCategory,
} from "@/lib/types";
import { styles } from "./pillarStyles";

const CATEGORY_ORDER: GutSourceCategory[] = ["fermented", "prebiotic", "fiber"];

function openGutShop() {
  tapFeedback();
  router.push({ pathname: "/(tabs)/shop", params: { filter: "gut_health" } });
}

// ---------- small info modal (shared by info circles) ----------

function InfoModal({
  visible,
  title,
  text,
  dose,
  onClose,
}: {
  visible: boolean;
  title: string;
  text: string;
  dose?: string;
  onClose: () => void;
}) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={local.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[local.modalCard, { backgroundColor: c.surface, borderColor: c.border }]}
          onPress={() => {}}
        >
          <View style={styles.rowBetween}>
            <Text style={[local.modalTitle, { color: c.ink }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Schließen">
              <Feather name="x" size={18} color={c.tertiary} />
            </Pressable>
          </View>
          <Text style={[styles.bodyText, { color: c.secondary, marginTop: 8 }]}>{text}</Text>
          {dose ? (
            <View style={[local.doseRow, { borderColor: c.border }]}>
              <Feather name="target" size={13} color={c.ink} />
              <Text style={[styles.captionText, { color: c.ink, flex: 1 }]}>
                Optimale Dosis: {dose}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Small "i" circle that opens the info modal for a curated quick source. */
function InfoDot({ onPress, label }: { onPress: () => void; label: string }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Info zu ${label}`}
      style={[local.infoDot, { borderColor: c.borderStrong }]}
    >
      <Text style={[local.infoDotText, { color: c.secondary }]}>i</Text>
    </Pressable>
  );
}

// ---------- custom source form (bottom-sheet style modal) ----------

function CustomSourceSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const { addCustomGutHealthSource } = useFoodLoop();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("Portion");
  const [category, setCategory] = useState<GutSourceCategory>("fermented");

  const parsedAmount = Number(amount.replace(",", "."));
  const valid = name.trim().length > 0 && Number.isFinite(parsedAmount) && parsedAmount > 0 && unit.trim().length > 0;

  const submit = () => {
    if (!valid) return;
    tapFeedback();
    addCustomGutHealthSource({
      name: name.trim(),
      unit: unit.trim(),
      amount: parsedAmount,
      category,
    });
    showToast({ message: "Eigenes Lebensmittel angelegt" });
    setName("");
    setAmount("1");
    setUnit("Portion");
    setCategory("fermented");
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={local.sheetBackdrop} onPress={onClose}>
        <Pressable
          style={[local.sheetCard, { backgroundColor: c.surface, borderColor: c.border }]}
          onPress={() => {}}
        >
          <View style={styles.rowBetween}>
            <Text style={[local.modalTitle, { color: c.ink }]}>Eigenes Lebensmittel anlegen</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Schließen">
              <Feather name="x" size={18} color={c.tertiary} />
            </Pressable>
          </View>

          <Text style={[local.fieldLabel, { color: c.secondary }]}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="z. B. Miso-Suppe"
            placeholderTextColor={c.tertiary}
            style={[styles.customInput, { borderColor: c.border, color: c.ink }]}
          />

          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={[local.fieldLabel, { color: c.secondary }]}>Menge</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="1"
                placeholderTextColor={c.tertiary}
                style={[styles.customInput, { borderColor: c.border, color: c.ink }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[local.fieldLabel, { color: c.secondary }]}>Einheit</Text>
              <TextInput
                value={unit}
                onChangeText={setUnit}
                placeholder="Portion / g / Glas"
                placeholderTextColor={c.tertiary}
                style={[styles.customInput, { borderColor: c.border, color: c.ink }]}
              />
            </View>
          </View>

          <Text style={[local.fieldLabel, { color: c.secondary }]}>Kategorie</Text>
          <View style={styles.mealChips}>
            {CATEGORY_ORDER.map((cat) => {
              const active = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => {
                    tapFeedback();
                    setCategory(cat);
                  }}
                  style={[
                    styles.mealChip,
                    {
                      borderColor: active ? c.ink : c.borderStrong,
                      backgroundColor: active ? c.ink : "transparent",
                    },
                  ]}
                >
                  <Text style={[styles.mealChipText, { color: active ? c.surface : c.ink }]}>
                    {GUT_CATEGORY_LABEL[cat]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={submit}
            disabled={!valid}
            accessibilityRole="button"
            accessibilityLabel="Lebensmittel speichern"
            style={[
              local.primaryBtn,
              { backgroundColor: c.ink, opacity: valid ? 1 : 0.4 },
            ]}
          >
            <Feather name="check" size={15} color={c.surface} />
            <Text style={[local.primaryBtnText, { color: c.surface }]}>Speichern</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------- Track tab: gut-health tracker ----------

export function GutHealthTracker({
  today,
  autoOpen = false,
}: {
  today: DayMetrics;
  autoOpen?: boolean;
}) {
  const c = useColors();
  const {
    fuelIntakes,
    addFuelIntake,
    removeFuelIntake,
    gutHealthQuickSources,
    removeGutHealthQuickSource,
  } = useFoodLoop();
  const [infoSource, setInfoSource] = useState<GutHealthQuickSource | null>(null);
  const [showCustomSheet, setShowCustomSheet] = useState(false);

  const todayIntakes = fuelIntakes.filter(
    (i) => i.date === today.date && (i.kind === "fermented" || i.kind === "prebiotic"),
  );
  const gut = gutHealthDeepDive(today, fuelIntakes.filter((i) => i.date === today.date));

  const grouped = useMemo(() => {
    const map: Record<GutSourceCategory, GutHealthQuickSource[]> = {
      fermented: [],
      prebiotic: [],
      fiber: [],
    };
    for (const s of gutHealthQuickSources) map[s.category].push(s);
    return map;
  }, [gutHealthQuickSources]);

  const logSource = (s: GutHealthQuickSource) => {
    tapFeedback();
    addFuelIntake({
      kind: gutCategoryToIntakeKind(s.category),
      label: gutSourceLabel(s),
      amount: 1,
    });
  };

  return (
    <FeatureSection
      icon="activity"
      title="Darmgesundheit"
      tag="GUT-BRAIN"
      summary={gut.summary}
      defaultOpen={autoOpen}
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

      {/* Quick-add sources from context, grouped by category */}
      {CATEGORY_ORDER.map((cat) =>
        grouped[cat].length > 0 ? (
          <View key={cat}>
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 12, marginBottom: 8 }]}>
              {cat === "fermented"
                ? "Fermentierte Lebensmittel"
                : cat === "prebiotic"
                  ? "Präbiotika"
                  : "Ballaststoffreich"}
            </Text>
            <View style={styles.mealChips}>
              {grouped[cat].map((s) => (
                <View
                  key={s.id}
                  style={[styles.mealChip, { borderColor: c.borderStrong, gap: 6 }]}
                >
                  <Pressable
                    onPress={() => logSource(s)}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.name} loggen`}
                    style={({ pressed }) => [
                      { flexDirection: "row", alignItems: "center", gap: 5, opacity: pressed ? 0.6 : 1 },
                    ]}
                  >
                    <Feather name="plus" size={13} color={c.ink} />
                    <Text style={[styles.mealChipText, { color: c.ink }]}>
                      {s.name} · {s.amount} {s.unit}
                    </Text>
                  </Pressable>
                  {!s.isCustom && s.infoText ? (
                    <InfoDot label={s.name} onPress={() => setInfoSource(s)} />
                  ) : null}
                  {s.isCustom ? (
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        removeGutHealthQuickSource(s.id);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`${s.name} aus Schnelltracking entfernen`}
                    >
                      <Feather name="x" size={13} color={c.tertiary} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ) : null,
      )}

      {/* Custom source + shop link */}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Pressable
          onPress={() => {
            tapFeedback();
            setShowCustomSheet(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Eigenes Lebensmittel anlegen"
          style={({ pressed }) => [
            local.outlineBtn,
            { borderColor: c.borderStrong, flex: 1, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Feather name="plus-circle" size={14} color={c.ink} />
          <Text style={[local.outlineBtnText, { color: c.ink }]}>Eigenes Lebensmittel</Text>
        </Pressable>
        <Pressable
          onPress={openGutShop}
          accessibilityRole="button"
          accessibilityLabel="Im Shop finden"
          style={({ pressed }) => [
            local.outlineBtn,
            { borderColor: c.borderStrong, flex: 1, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Feather name="shopping-bag" size={14} color={c.ink} />
          <Text style={[local.outlineBtnText, { color: c.ink }]}>Im Shop finden</Text>
        </Pressable>
      </View>

      {/* Logged entries */}
      {todayIntakes.length > 0 && (
        <View style={{ gap: 6, marginTop: 8 }}>
          {todayIntakes.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>
                {i.label}
                <Text style={{ color: c.tertiary, fontFamily: "Inter_400Regular", fontSize: 11 }}>
                  {" "}·{" "}{i.kind === "fermented" ? "+2 g Ballast." : "+5 g Ballast."}
                </Text>
              </Text>
              <Pressable
                onPress={() => {
                  tapFeedback();
                  removeFuelIntake(i.id);
                }}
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

      {todayIntakes.length === 0 && <Callout icon="info" text={gut.tip} />}

      <InfoModal
        visible={infoSource != null}
        title={infoSource?.name ?? ""}
        text={infoSource?.infoText ?? ""}
        dose={infoSource?.optimalDose}
        onClose={() => setInfoSource(null)}
      />
      <CustomSourceSheet visible={showCustomSheet} onClose={() => setShowCustomSheet(false)} />
    </FeatureSection>
  );
}

// ---------- Insights tab: gut-health insight card ----------

export function GutHealthInsightCard({
  today,
  history,
}: {
  today: DayMetrics;
  history: DayMetrics[];
}) {
  const c = useColors();
  const { fuelIntakes } = useFoodLoop();
  const [showWhy, setShowWhy] = useState(false);

  const todayIntakes = fuelIntakes.filter((i) => i.date === today.date);
  const gut = gutHealthDeepDive(today, todayIntakes);
  const contributions = gutContributions(todayIntakes);
  const recommendation = gutRecommendation(gut);
  const brain = gutBrainInsight(history);

  return (
    <FeatureSection
      icon="activity"
      title="Darmgesundheit"
      tag="GUT-BRAIN"
      summary={gut.summary}
    >
      {/* Gut score overview */}
      <View style={{ flexDirection: "row", gap: 10 }}>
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
        <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
            {gut.fiberG} g
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
            Ballaststoffe
          </Text>
          <StatusPill label={gut.fiberStatus} tone={gut.fiberStatus === "niedrig" ? "warn" : "good"} />
        </View>
        <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
            {gut.fermentedCount + gut.prebioticCount}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
            Quellen heute
          </Text>
          <StatusPill
            label={gut.fermentedCount + gut.prebioticCount > 0 ? "erfasst" : "keine"}
            tone={gut.fermentedCount + gut.prebioticCount > 0 ? "good" : "warn"}
          />
        </View>
      </View>

      {/* Info circle: why gut health matters */}
      <Pressable
        onPress={() => {
          tapFeedback();
          setShowWhy(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Warum Darmgesundheit wichtig ist"
        style={({ pressed }) => [
          { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <View style={[local.infoDot, { borderColor: c.borderStrong }]}>
          <Text style={[local.infoDotText, { color: c.secondary }]}>i</Text>
        </View>
        <Text style={[styles.captionText, { color: c.secondary }]}>
          Warum ist Darmgesundheit wichtig?
        </Text>
      </Pressable>

      {/* Per-food contribution list */}
      <Text style={[styles.subLabel, { color: c.ink, marginTop: 12, marginBottom: 8 }]}>
        Lebensmittel-Analyse heute
      </Text>
      {contributions.length > 0 ? (
        <View style={{ gap: 6 }}>
          {contributions.map((r) => (
            <View key={r.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]} numberOfLines={1}>
                {r.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                +{r.fiberG} g
              </Text>
              <View style={[local.shareTag, { borderColor: c.borderStrong }]}>
                <Text style={[local.shareTagText, { color: c.secondary }]}>{r.sharePct} %</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Heute noch keine Darm-Quellen geloggt — jede erfasste Quelle taucht hier mit ihrem Beitrag auf.
        </Text>
      )}

      {/* Gut-brain line from own history */}
      {brain.status === "ok" ? (
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 10 }]}>{brain.mindLink}</Text>
      ) : null}

      {/* Recommendation */}
      <View style={{ marginTop: 10 }}>
        <Callout icon="compass" text={recommendation} />
      </View>

      {/* Action buttons */}
      <View style={{ gap: 8, marginTop: 12 }}>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push({
              pathname: "/pillar/[key]",
              params: { key: "fuel", tab: "track", gut: "1" },
            });
          }}
          accessibilityRole="button"
          accessibilityLabel="Jetzt Tracken"
          style={({ pressed }) => [
            local.primaryBtn,
            { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Feather name="plus" size={15} color={c.surface} />
          <Text style={[local.primaryBtnText, { color: c.surface }]}>Jetzt Tracken</Text>
        </Pressable>
        <Pressable
          onPress={openGutShop}
          accessibilityRole="button"
          accessibilityLabel="Jetzt bestellen"
          style={({ pressed }) => [
            local.outlineBtn,
            { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Feather name="shopping-bag" size={14} color={c.ink} />
          <Text style={[local.outlineBtnText, { color: c.ink }]}>
            Du hast nichts davon zuhause? → Jetzt bestellen
          </Text>
        </Pressable>
      </View>

      <InfoModal
        visible={showWhy}
        title="Warum Darmgesundheit?"
        text={GUT_HEALTH_WHY}
        onClose={() => setShowWhy(false)}
      />
    </FeatureSection>
  );
}

const local = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
  },
  modalTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15, flex: 1, paddingRight: 12 },
  doseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    paddingBottom: 34,
    gap: 4,
  },
  fieldLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    marginTop: 12,
    marginBottom: 6,
  },
  infoDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  infoDotText: { fontFamily: "Inter_600SemiBold", fontSize: 10, lineHeight: 12 },
  shareTag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginLeft: 8,
  },
  shareTagText: { fontFamily: "Inter_600SemiBold", fontSize: 10 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 12,
  },
  primaryBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  outlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  outlineBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 12.5, textAlign: "center" },
});
