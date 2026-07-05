// Demo imagery for FoodLoop Connect partners (temporary stock photos).
// Mapped by partner id first (for hand-picked variety), then by category so
// live partners without an explicit photo still render a fitting image.

import type { ImageSourcePropType } from "react-native";

import type { PartnerCategory } from "./types";

const IMG = {
  yoga: require("../assets/images/partners/yoga.jpg") as ImageSourcePropType,
  recovery: require("../assets/images/partners/recovery.jpg") as ImageSourcePropType,
  spa: require("../assets/images/partners/spa.jpg") as ImageSourcePropType,
  running: require("../assets/images/partners/running.jpg") as ImageSourcePropType,
  fitness: require("../assets/images/partners/fitness.jpg") as ImageSourcePropType,
  pilates: require("../assets/images/partners/pilates.jpg") as ImageSourcePropType,
  calisthenics: require("../assets/images/partners/calisthenics.jpg") as ImageSourcePropType,
  breathwork: require("../assets/images/partners/breathwork.jpg") as ImageSourcePropType,
};

const BY_CATEGORY: Record<PartnerCategory, ImageSourcePropType> = {
  Yoga: IMG.yoga,
  Fitness: IMG.fitness,
  Pilates: IMG.pilates,
  Recovery: IMG.recovery,
  Laufen: IMG.running,
  Calisthenics: IMG.calisthenics,
  Nutrition: IMG.fitness,
};

// Hand-picked overrides for specific demo partners so recovery variants differ.
const BY_ID: Record<string, ImageSourcePropType> = {
  p3: IMG.spa, // Isar Recovery Lab (sauna/cold)
  p8: IMG.breathwork, // Atemraum Breathwork
};

export function partnerImage(
  partner: { id?: string; category: PartnerCategory },
): ImageSourcePropType {
  if (partner.id && BY_ID[partner.id]) return BY_ID[partner.id];
  return BY_CATEGORY[partner.category] ?? IMG.fitness;
}
