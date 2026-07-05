// Scoped accent palette for the FoodLoop Mind pillar screen.
// Historically a pastel color exception; per user request, reverted to strict
// monochrome while KEEPING the pastel-era layout (hero card, "Currently
// Playing" player, gradient covers, chip grid). Every value below maps 1:1
// onto grayscale so hierarchy is carried by shade only — matches
// constants/colors.ts semantics without importing it directly, so the
// Mind-specific components can still reference MIND_ACCENT.* unchanged.
// Import ONLY inside Mind-specific components (MindDetailScreen,
// MindFeatures, the "mind" branch of ProtocolPlayer / PillarSharedParts, and
// breathwork.tsx) — never for Recover/Move/Fuel/Twin/Home/Profile.

export const MIND_ACCENT = {
  // Hero card background — soft light-gray wash (top-left to bottom-right).
  heroGradient: ["#F5F5F7", "#ECECEE", "#E4E4E7"] as const,
  // "Currently Playing" cover art — layered dark-to-mid grayscale swirl.
  coverGradient: ["#3A3A3C", "#6E6E73", "#AEAEB2"] as const,
  // Small mood/track chip covers (rotates through per-index in lists).
  chipGradients: [
    ["#C7C7CC", "#AEAEB2"],
    ["#AEAEB2", "#8E8E93"],
    ["#DCDCDE", "#C7C7CC"],
    ["#E4E4E7", "#DCDCDE"],
  ] as const,
  // Ink stays dark for legibility on the light washes.
  ink: "#1D1D1F",
  secondary: "#6E6E73",
  tertiary: "#A1A1A6",
  // Card surface + soft border, matches colors.ts surface/border tone.
  surface: "#FFFFFF",
  border: "rgba(0,0,0,0.08)",
  borderStrong: "rgba(0,0,0,0.14)",
  // Progress bar + primary button gradient (dark grays).
  progressTrack: "rgba(0,0,0,0.10)",
  buttonGradient: ["#3A3A3C", "#1D1D1F"] as const,
  glow: "rgba(0,0,0,0.18)",
};
