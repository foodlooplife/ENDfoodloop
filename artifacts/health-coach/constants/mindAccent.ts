// Scoped pastel accent palette for the FoodLoop Mind pillar screen.
// Intentionally NOT part of constants/colors.ts (which stays strictly monochrome).
// The user explicitly sanctioned Mind as a colorful exception, analogous to the
// existing Connect/Studio-Booking accent (constants/connectAccent.ts) and the
// light-blue Digital Twin hologram. Import ONLY inside Mind-specific components
// (MindDetailScreen, MindFeatures, the "mind" branch of ProtocolPlayer /
// PillarSharedParts, and breathwork.tsx) — never in constants/colors.ts and
// never for Recover/Move/Fuel/Twin/Home/Profile.

export const MIND_ACCENT = {
  // Hero card background — soft blue → lilac → pink wash (top-left to bottom-right).
  heroGradient: ["#DCEBFF", "#E9E1FB", "#FBE3F0"] as const,
  // "Currently Playing" cover art — richer pink/purple/blue swirl, matches the
  // reference screenshot's gradient artwork tile.
  coverGradient: ["#8FD3FE", "#C9A6F5", "#F6A8D8"] as const,
  // Small mood/track chip covers (rotates through per-index in lists).
  chipGradients: [
    ["#AEE1FF", "#C9CBFB"],
    ["#F6C6E0", "#F3A6C9"],
    ["#D8C6FB", "#AEE1FF"],
    ["#FBD9C6", "#F6C6E0"],
  ] as const,
  // Ink stays dark for legibility on the light pastel washes.
  ink: "#2B2438",
  secondary: "#6E6478",
  tertiary: "#9C93A8",
  // Card surface + soft border, close to white but warmer than colors.ts surface.
  surface: "#FDFBFF",
  border: "rgba(120, 90, 160, 0.12)",
  borderStrong: "rgba(120, 90, 160, 0.22)",
  // Progress bar + primary button gradient (purple → pink).
  progressTrack: "rgba(120, 90, 160, 0.14)",
  buttonGradient: ["#B79CF2", "#EFA0D0"] as const,
  glow: "rgba(199, 160, 240, 0.35)",
};
