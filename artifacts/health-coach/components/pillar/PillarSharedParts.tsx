import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { UpgradeGate } from "@/components/UpgradeGate";
import { ProtocolPlayer } from "@/components/ProtocolPlayer";
import { ProgressBar, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { MIND_ACCENT } from "@/constants/mindAccent";
import { clamp, suggestTodayProtocol } from "@/lib/pillarEngines";
import { pillarProtocol } from "@/lib/protocols";
import { exerciseProvider, foodProvider, protocolProvider } from "@/lib/providers";
import { DayMetrics, MetricBreakdown, PillarKey, Protocol, ScoreResult } from "@/lib/types";
import { MindPlayerCard } from "./MindPlayerCard";
import { styles } from "./pillarStyles";

// ============================================================
// Shared pieces used across the dedicated per-pillar detail screens
// (Recover/Move/Fuel/Mind). Extracted from the old generic
// app/pillar/[key].tsx screen so every dedicated screen can reuse the
// exact same protocol/library/metric building blocks.
// ============================================================

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function sparkValue(pk: PillarKey, d: DayMetrics): number {
  switch (pk) {
    case "recover":
      return clamp((d.hrv / 80) * 100);
    case "move":
      return clamp((d.steps / 12000) * 100);
    case "fuel":
      return clamp((d.protein / 140) * 100);
    case "mind":
      return clamp(((5 - d.stress) / 4) * 100);
  }
}

export function SectionTitle({ text }: { text: string }) {
  const c = useColors();
  return (
    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3, marginTop: 28, marginBottom: 12 }}>
      {text}
    </Text>
  );
}

export function ProtocolCard({ pk, score, today }: { pk: PillarKey; score: ScoreResult; today: DayMetrics }) {
  const c = useColors();
  const p = pillarProtocol(pk, score, today);
  // Sanctioned color exception: Mind renders on the pastel palette instead of
  // the strict monochrome surfaces every other pillar uses.
  const m = pk === "mind";
  const surface = m ? MIND_ACCENT.surface : c.surface;
  const border = m ? MIND_ACCENT.border : c.border;
  const ink = m ? MIND_ACCENT.ink : c.ink;
  const secondary = m ? MIND_ACCENT.secondary : c.secondary;
  const borderStrong = m ? MIND_ACCENT.borderStrong : c.borderStrong;

  const header = (
    <View style={[styles.protocol, { backgroundColor: surface, borderColor: border, borderRadius: c.radiusLg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Feather name="check-circle" size={16} color={ink} />
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: ink, letterSpacing: -0.2 }}>
          Protokoll heute
        </Text>
      </View>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: ink, marginTop: 8 }}>
        {p.headline}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: secondary, lineHeight: 19, marginTop: 4 }}>
        {p.rationale}
      </Text>
    </View>
  );

  const steps = (
    <View style={[styles.protocol, { backgroundColor: surface, borderColor: border, borderRadius: c.radiusLg }]}>
      <View style={{ gap: 12 }}>
        {p.steps.map((step, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <View style={[styles.stepNum, { borderColor: borderStrong }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: ink }}>{i + 1}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, color: ink, lineHeight: 20 }}>
              {step}
            </Text>
          </View>
        ))}
      </View>

      {p.avoid ? (
        <View style={[styles.avoid, { backgroundColor: withAlpha(ink, 0.05) }]}>
          <Feather name="slash" size={14} color={ink} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: secondary, lineHeight: 18 }}>
            {p.avoid}
          </Text>
        </View>
      ) : null}

      {m ? (
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push(p.cta.href as any);
          }}
          style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
        >
          <LinearGradient
            colors={MIND_ACCENT.buttonGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.protocolCta}
          >
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
              {p.cta.label}
            </Text>
            <Feather name="arrow-right" size={16} color="#fff" />
          </LinearGradient>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push(p.cta.href as any);
          }}
          style={({ pressed }) => [
            styles.protocolCta,
            { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
            {p.cta.label}
          </Text>
          <Feather name="arrow-right" size={16} color="#fff" />
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      {header}
      <UpgradeGate featureKey="pillar_protocol_steps">
        {steps}
      </UpgradeGate>
    </View>
  );
}

export function MetricRow({ metric, color }: { metric: MetricBreakdown; color: string }) {
  const c = useColors();
  return (
    <View style={[styles.metricCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          {metric.label}
        </Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
          {metric.displayValue}
        </Text>
      </View>
      <View style={{ marginTop: 10, marginBottom: 8 }}>
        <ProgressBar value={metric.score} color={color} />
      </View>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 18 }}>
        {metric.explanation}
      </Text>
    </View>
  );
}

// ============================================================
// Geführte Protokolle (Plan): runnable protocolProvider playbooks.
// Starting one opens the ProtocolPlayer; finishing it → completeProtocol,
// whose effect the deterministic feedback loop folds into today's score.
// A smart suggestion card is pinned at the top — deterministic ranking by
// today's weakest driver; no LLM involved.
// ============================================================
export function GuidedProtocols({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const { today, history, score, completeProtocol, protocolCompletions } = useFoodLoop();
  const [active, setActive] = useState<Protocol | null>(null);
  // Sanctioned color exception: Mind renders on the pastel palette instead of
  // the strict monochrome surfaces every other pillar uses.
  const m = pk === "mind";

  const protocols = protocolProvider.list({ pillar: pk });
  const doneToday = (id: string) =>
    protocolCompletions.some((x) => x.date === today.date && x.protocolId === id);
  const isBreath = (p: Protocol) =>
    !!p.effect.breathworkDone || p.goalTags.includes("atmung");

  const recoverScore = score.pillars.recover.score;
  const suggestion = React.useMemo(
    () => suggestTodayProtocol(today, history, recoverScore, pk, protocols),
    [today, history, recoverScore, pk, protocols],
  );

  const startProtocol = (p: Protocol) => {
    tapFeedback();
    setActive(p);
  };

  return (
    <>
      <SectionTitle text="Geführte Protokolle" />
      <Text style={[styles.captionText, { color: c.secondary, marginTop: -4 }]}>
        Starte eine geführte Sitzung — sie schließt das Protokoll ab und der Effekt
        fließt in den heutigen Score.
      </Text>

      {/* ── Smart Suggestion — pinned top card ── */}
      {suggestion && (
        m ? (
          <View style={{ marginTop: 8 }}>
            <MindPlayerCard
              title={suggestion.protocol.title}
              subtitle={`${suggestion.protocol.durationMin} Min · ${suggestion.reason}`}
              elapsedSec={0}
              totalSec={suggestion.protocol.durationMin * 60}
              playing={false}
              onPressPlay={() => startProtocol(suggestion.protocol)}
            />
          </View>
        ) : (
        <Pressable
          onPress={() => startProtocol(suggestion.protocol)}
          style={({ pressed }) => [
            {
              backgroundColor: c.ink,
              borderRadius: c.radiusLg,
              padding: 16,
              marginTop: 8,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <View style={{
              backgroundColor: "rgba(255,255,255,0.15)",
              borderRadius: 6,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: "#fff", letterSpacing: 1.2 }}>
                EMPFOHLEN FÜR HEUTE
              </Text>
            </View>
            {doneToday(suggestion.protocol.id) && (
              <View style={{ backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: "rgba(255,255,255,0.8)", letterSpacing: 0.5 }}>
                  Heute erledigt
                </Text>
              </View>
            )}
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: "#fff", letterSpacing: -0.3, marginBottom: 4 }}>
            {suggestion.protocol.title}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.72)", lineHeight: 19, marginBottom: 10 }}>
            {suggestion.reason}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
              {suggestion.protocol.durationMin} Min
              {isBreath(suggestion.protocol) ? " · Atem-Sitzung" : ""}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Feather name={doneToday(suggestion.protocol.id) ? "rotate-ccw" : "play"} size={13} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>
                {doneToday(suggestion.protocol.id) ? "Erneut starten" : "Jetzt starten"}
              </Text>
            </View>
          </View>
        </Pressable>
        )
      )}

      {/* ── All protocols list ── */}
      <View style={{ gap: 10, marginTop: suggestion ? 12 : 4 }}>
        {protocols.map((p) => {
          const done = doneToday(p.id);
          const isSuggested = suggestion?.protocol.id === p.id;
          const rowSurface = m ? MIND_ACCENT.surface : c.surface;
          const rowBorder = m ? (isSuggested ? MIND_ACCENT.ink : MIND_ACCENT.border) : (isSuggested ? c.ink : c.border);
          const rowInk = m ? MIND_ACCENT.ink : c.ink;
          const rowSecondary = m ? MIND_ACCENT.secondary : c.secondary;
          const rowTertiary = m ? MIND_ACCENT.tertiary : c.tertiary;
          return (
            <View
              key={p.id}
              style={[
                styles.libRow,
                {
                  backgroundColor: rowSurface,
                  borderColor: rowBorder,
                  borderRadius: c.radius,
                  borderWidth: isSuggested ? 1.5 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={[styles.libTitle, { color: rowInk }]}>{p.title}</Text>
                  {done && (
                    <View style={{ backgroundColor: rowSurface, borderWidth: StyleSheet.hairlineWidth, borderColor: m ? MIND_ACCENT.borderStrong : c.borderStrong, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 9, color: rowTertiary, letterSpacing: 0.5 }}>
                        Heute
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.libDetail, { color: rowSecondary }]} numberOfLines={2}>
                  {p.summary}
                </Text>
                <Text style={[styles.libMeta, { color: rowTertiary }]}>
                  {p.durationMin} Min · {p.goalTags.join(", ")}
                  {isBreath(p) ? " · Atem-Sitzung" : ""}
                </Text>
              </View>
              {m ? (
                <Pressable
                  onPress={() => startProtocol(p)}
                  style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
                >
                  <LinearGradient colors={MIND_ACCENT.buttonGradient} style={styles.libBtn}>
                    <Feather name={done ? "rotate-ccw" : "play"} size={13} color="#fff" />
                    <Text style={[styles.libBtnText, { color: "#fff" }]}>
                      {done ? "Erneut" : "Starten"}
                    </Text>
                  </LinearGradient>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => startProtocol(p)}
                  style={({ pressed }) => [
                    styles.libBtn,
                    { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Feather name={done ? "rotate-ccw" : "play"} size={13} color="#fff" />
                  <Text style={[styles.libBtnText, { color: "#fff" }]}>
                    {done ? "Erneut" : "Starten"}
                  </Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>

      <ProtocolPlayer
        protocol={active}
        onClose={() => setActive(null)}
        onComplete={(p) =>
          completeProtocol({
            protocolId: p.id,
            pillar: p.pillar,
            title: p.title,
            effect: p.effect,
          })
        }
      />
    </>
  );
}

// Bibliothek als kollabierbare Such-/Filtersektion innerhalb von Track (Mind-IA):
// kein eigener Tab mehr, aber alle Inhalte bleiben durchsuchbar erreichbar.
export function CollapsibleLibrarySection({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginTop: 8 }}>
      <Pressable
        onPress={() => {
          tapFeedback();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.detailToggle,
          { backgroundColor: c.surface, borderColor: c.border },
          pressed && { opacity: 0.75 },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="book-open" size={15} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
            Bibliothek durchsuchen
          </Text>
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={c.secondary} />
      </Pressable>
      {open && <LibraryTab pk={pk} />}
    </View>
  );
}

export function LibraryTab({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const {
    today,
    logWorkoutSession,
    addFoodLog,
    completeProtocol,
    workoutSessions,
    foodLogs,
    protocolCompletions,
  } = useFoodLoop();
  const [search, setSearch] = useState("");

  const exercises =
    pk === "move" ? exerciseProvider.list({ pillar: "move", search }) : [];
  const foods = pk === "fuel" ? foodProvider.list({ search }) : [];
  const protocols = protocolProvider.list({ pillar: pk, search });

  const doneToday = (ids: { protocolId?: string }[], id: string) =>
    ids.some((x) => x.protocolId === id);

  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Feather name="search" size={16} color={c.tertiary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Bibliothek durchsuchen…"
          placeholderTextColor={c.tertiary}
          style={[styles.searchInput, { color: c.ink }]}
        />
      </View>

      {pk === "move" && (
        <>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable onPress={() => { tapFeedback(); router.push("/run/active?type=easy"); }} style={[styles.libCta, { backgroundColor: c.ink }]}>
              <Feather name="play" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Lauf starten</Text>
            </Pressable>
            <Pressable onPress={() => { tapFeedback(); router.push("/move/builder"); }} style={[styles.libCta, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong }]}>
              <Feather name="plus" size={15} color={c.ink} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Workout bauen</Text>
            </Pressable>
          </View>
          <SectionTitle text={`Übungen (${exercises.length})`} />
          <View style={{ gap: 10 }}>
            {exercises.slice(0, 16).map((e) => (
              <LibraryItem
                key={e.id}
                title={e.name}
                detail={`${e.category} · ${e.difficulty} · Last ${e.loadPerSet}/Satz`}
                meta={e.equipment.length ? e.equipment.join(", ") : "Körpergewicht"}
                actionLabel="Loggen"
                onOpen={() => { tapFeedback(); router.push(`/exercise/${e.id}`); }}
                onAction={() => {
                  tapFeedback();
                  logWorkoutSession({
                    title: e.name,
                    category: e.category,
                    sets: [
                      { id: uid(), exerciseId: e.id, reps: 10, rpe: 7, done: true },
                      { id: uid(), exerciseId: e.id, reps: 10, rpe: 7, done: true },
                      { id: uid(), exerciseId: e.id, reps: 10, rpe: 8, done: true },
                    ],
                    durationMin: 15,
                    load: Math.round(e.loadPerSet * 3),
                    completed: true,
                  });
                }}
              />
            ))}
          </View>
        </>
      )}

      {pk === "fuel" && (
        <>
          <SectionTitle text={`Lebensmittel (${foods.length})`} />
          <View style={{ gap: 10 }}>
            {foods.slice(0, 16).map((f) => (
              <LibraryItem
                key={f.id}
                title={f.name}
                detail={`${f.category} · ${f.servingLabel}`}
                meta={`${f.protein} g P · ${f.fiber} g Ballast · ${f.calories} kcal`}
                actionLabel="Loggen"
                onAction={() => {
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
              />
            ))}
          </View>
        </>
      )}

      <SectionTitle text={`Protokolle (${protocols.length})`} />
      <View style={{ gap: 10 }}>
        {protocols.map((p) => {
          const done = doneToday(protocolCompletions.filter((x) => x.date === today.date), p.id);
          return (
            <LibraryItem
              key={p.id}
              title={p.title}
              detail={`${p.summary}`}
              meta={`${p.durationMin} Min · ${p.goalTags.join(", ")}`}
              actionLabel={done ? "Erledigt" : pk === "recover" ? "Starten" : "Abschließen"}
              done={done}
              onAction={() => {
                if (done) return;
                tapFeedback();
                if (pk === "recover") {
                  router.push(`/protocol/${p.id}` as any);
                  return;
                }
                completeProtocol({
                  protocolId: p.id,
                  pillar: p.pillar,
                  title: p.title,
                  effect: p.effect,
                });
              }}
            />
          );
        })}
      </View>

      <Text style={[styles.captionText, { color: c.tertiary, marginTop: 4 }]}>
        Heute geloggt: {workoutSessions.filter((s) => s.date === today.date).length} Workouts ·{" "}
        {foodLogs.filter((f) => f.date === today.date).length} Mahlzeiten ·{" "}
        {protocolCompletions.filter((x) => x.date === today.date).length} Protokolle.
        Abgeschlossene Aktionen fließen in den heutigen Score.
      </Text>
    </View>
  );
}

export function LibraryItem({
  title,
  detail,
  meta,
  actionLabel,
  onAction,
  onOpen,
  done,
}: {
  title: string;
  detail: string;
  meta: string;
  actionLabel: string;
  onAction: () => void;
  onOpen?: () => void;
  done?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.libRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <Pressable disabled={!onOpen} onPress={onOpen} style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={[styles.libTitle, { color: c.ink }]}>{title}</Text>
          {onOpen ? <Feather name="chevron-right" size={14} color={c.tertiary} /> : null}
        </View>
        <Text style={[styles.libDetail, { color: c.secondary }]} numberOfLines={2}>{detail}</Text>
        <Text style={[styles.libMeta, { color: c.tertiary }]}>{meta}</Text>
      </Pressable>
      <Pressable
        onPress={onAction}
        style={({ pressed }) => [
          styles.libBtn,
          {
            backgroundColor: done ? "transparent" : c.ink,
            borderColor: done ? c.border : c.ink,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        {done ? <Feather name="check" size={13} color={c.tertiary} /> : null}
        <Text style={[styles.libBtnText, { color: done ? c.tertiary : "#fff" }]}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}
