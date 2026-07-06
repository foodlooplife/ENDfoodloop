import { useLocalSearchParams } from "expo-router";
import React from "react";
import { FuelDetailScreen } from "@/components/pillar/FuelDetailScreen";
import { RecoverDetailScreen } from "@/components/pillar/RecoverDetailScreen";
import { MoveDetailScreen } from "@/components/pillar/MoveDetailScreen";
import { MindDetailScreen } from "@/components/pillar/MindDetailScreen";
import { PillarKey } from "@/lib/types";

const VALID: PillarKey[] = ["recover", "move", "fuel", "mind"];

// Thin dispatcher: every pillar now has its own premium detail screen
// (hero card + underline tabs, see FuelDetailScreen for the reference
// pattern). This screen only resolves `key` and hands off — no shared
// UI lives here anymore.
export default function PillarDetailScreen() {
  const { key, tab: tabParam, gut: gutParam, focus: focusParam } = useLocalSearchParams<{
    key: string;
    tab?: string;
    gut?: string;
    focus?: string;
  }>();
  const pk = (VALID.includes(key as PillarKey) ? key : "recover") as PillarKey;

  switch (pk) {
    case "fuel":
      return <FuelDetailScreen tabParam={tabParam} gutParam={gutParam} focusParam={focusParam} />;
    case "recover":
      return <RecoverDetailScreen tabParam={tabParam} />;
    case "move":
      return <MoveDetailScreen tabParam={tabParam} />;
    case "mind":
      return <MindDetailScreen tabParam={tabParam} />;
  }
}
