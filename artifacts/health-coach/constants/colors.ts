// FoodLoop design tokens — calm premium Apple-style MONOCHROME (black & white) system.
// Source of truth for all colors. Reference via the useColors() hook.
// Identity is strictly grayscale: hierarchy is carried by shade + weight, never hue.

const palette = {
  // Surfaces
  background: "#F5F5F7",
  backgroundAlt: "#FAFAFA",
  surface: "#FFFFFF",
  surfaceTranslucent: "rgba(255,255,255,0.72)",
  surfaceSunken: "#ECECEE",

  // Ink
  text: "#1D1D1F",
  ink: "#1D1D1F",
  secondary: "#6E6E73",
  tertiary: "#A1A1A6",

  // Lines
  border: "rgba(0,0,0,0.08)",
  borderStrong: "rgba(0,0,0,0.14)",
  input: "rgba(0,0,0,0.08)",

  // Grayscale ramp (darkest → lightest) — the only "accent" system.
  g1: "#1D1D1F",
  g2: "#3A3A3C",
  g3: "#48484A",
  g4: "#6E6E73",
  g5: "#8E8E93",
  g6: "#AEAEB2",
  g7: "#C7C7CC",

  // Former semantic accents — remapped to grayscale so every existing
  // reference stays strictly black & white.
  green: "#1D1D1F",
  blue: "#3A3A3C",
  orange: "#6E6E73",
  purple: "#48484A",
  indigo: "#1D1D1F",
  teal: "#6E6E73",
  red: "#1D1D1F",
  yellow: "#8E8E93",

  // Pillar identity — four distinct grays (icons carry the rest of the meaning).
  recover: "#1D1D1F",
  move: "#48484A",
  fuel: "#6E6E73",
  mind: "#8E8E93",
};

const colors = {
  light: {
    ...palette,
    // Aliases expected by scaffold components / hooks
    foreground: palette.ink,
    card: palette.surface,
    cardForeground: palette.ink,
    primary: palette.ink,
    primaryForeground: "#FFFFFF",
    secondaryForeground: palette.ink,
    muted: palette.surfaceSunken,
    mutedForeground: palette.secondary,
    accent: palette.ink,
    accentForeground: "#FFFFFF",
    destructive: palette.ink,
    destructiveForeground: "#FFFFFF",
    tint: palette.ink,
  },
  // Dark omitted on purpose — FoodLoop ships a light identity. The
  // useColors() hook falls back to light when no dark key exists.
  radius: 18,
  radiusSm: 12,
  radiusLg: 28,
};

export default colors;
