/**
 * ModelUpdateNote — a subtle, non-alarming note that appears when a model or
 * policy update recently changed HOW the FoodLoop Score / recommendations are
 * computed. It is a pure read of the version fields already stamped on the
 * user's stored score rows (Kap. 12.1) — it never recomputes anything.
 *
 * Only shown to signed-in users whose most recent score carries a newer model
 * version set than the previous one. Dismissible; the dismissal is keyed to the
 * specific change signature, so a later update surfaces a fresh note.
 */
import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@clerk/expo";
import {
  useGetScoreModelChanges,
  getGetScoreModelChangesQueryKey,
  ScoreModelChangeChangedStagesItem,
  type ScoreModelChangeChangedStagesItem as StageKey,
} from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";
import { tapFeedback, withAlpha } from "@/components/ui";

const DISMISS_KEY = "model_update_note_dismissed";

// German, user-facing labels for each pipeline stage. Machine keys mirror the
// version fields; the note only ever names the areas that actually changed.
const STAGE_LABELS: Record<StageKey, string> = {
  [ScoreModelChangeChangedStagesItem.connectorVersion]: "Datenimport",
  [ScoreModelChangeChangedStagesItem.qualityModelVersion]: "Datenqualität",
  [ScoreModelChangeChangedStagesItem.featureVersion]: "Datenaufbereitung",
  [ScoreModelChangeChangedStagesItem.scoreModelVersion]: "Score-Berechnung",
  [ScoreModelChangeChangedStagesItem.recommendationPolicyVersion]: "Empfehlungen",
  [ScoreModelChangeChangedStagesItem.coachPromptVersion]: "Coach-Erklärungen",
};

function joinDE(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}`;
}

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
}

export function ModelUpdateNote() {
  const c = useColors();
  const { isSignedIn } = useAuth();
  const enabled = !!isSignedIn;

  const { data } = useGetScoreModelChanges({
    query: { enabled, queryKey: getGetScoreModelChangesQueryKey() },
  });

  // A stable signature for THIS change; dismissal is keyed to it so a future
  // update re-surfaces the note instead of staying hidden forever.
  const signature =
    data?.changed && data.changedStages.length
      ? `${data.effectiveDate ?? ""}::${[...data.changedStages].sort().join(",")}`
      : null;

  const [dismissedSig, setDismissedSig] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(DISMISS_KEY)
      .then((v) => {
        if (alive) setDismissedSig(v);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setHydrated(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!enabled || !hydrated || !signature || dismissedSig === signature) return null;

  const stageLabels = (data!.changedStages as StageKey[])
    .map((s) => STAGE_LABELS[s])
    .filter(Boolean);
  const areas = stageLabels.length ? joinDE(stageLabels) : "die Berechnung";
  const when = formatDate(data!.effectiveDate);

  const dismiss = () => {
    tapFeedback();
    setDismissedSig(signature);
    void AsyncStorage.setItem(DISMISS_KEY, signature);
  };

  return (
    <View
      style={{
        backgroundColor: withAlpha(c.ink, 0.04),
        borderColor: withAlpha(c.ink, 0.1),
        borderWidth: 1,
        borderRadius: c.radiusLg,
        padding: 16,
        flexDirection: "row",
        gap: 12,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: withAlpha(c.ink, 0.06),
        }}
      >
        <Feather name="refresh-cw" size={16} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
          Berechnung verfeinert
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 12.5,
            color: c.secondary,
            lineHeight: 18,
            marginTop: 3,
          }}
        >
          {`Wir haben ${areas} aktualisiert${when ? ` (seit ${when})` : ""}. Dein Score wird jetzt etwas präziser hergeleitet — deine Daten selbst bleiben unverändert.`}
        </Text>
      </View>
      <Pressable
        onPress={dismiss}
        hitSlop={8}
        accessibilityLabel="Hinweis ausblenden"
        style={{ padding: 2 }}
      >
        <Feather name="x" size={18} color={c.tertiary} />
      </Pressable>
    </View>
  );
}
