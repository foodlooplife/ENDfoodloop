// FoodLoop design tokens — calm premium Apple-style LIGHT system.
// Source of truth for all colors. Reference via the useColors() hook.

const palette = {
  // Surfaces
  background: "#F2F2F6",
  backgroundAlt: "#F7F7FA",
  surface: "#FFFFFF",
  surfaceTranslucent: "rgba(255,255,255,0.72)",
  surfaceSunken: "#ECECF1",

  // Ink
  text: "#0B0B0F",
  ink: "#111114",
  secondary: "#6E6E73",
  tertiary: "#A1A1A6",

  // Lines
  border: "rgba(0,0,0,0.07)",
  borderStrong: "rgba(0,0,0,0.12)",
  input: "rgba(0,0,0,0.07)",

  // Accents (iOS system tints, dialed calm)
  green: "#34C759",
  blue: "#0A84FF",
  orange: "#FF9F0A",
  purple: "#BF5AF2",
  indigo: "#5E5CE6",
  teal: "#30C7C0",
  red: "#FF453A",
  yellow: "#FFD60A",

  // Pillar identity colors
  recover: "#5E5CE6",
  move: "#0A84FF",
  fuel: "#34C759",
  mind: "#BF5AF2",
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
    accent: palette.indigo,
    accentForeground: "#FFFFFF",
    destructive: palette.red,
    destructiveForeground: "#FFFFFF",
    tint: palette.indigo,
  },
  // Dark omitted on purpose — FoodLoop ships a light identity. The
  // useColors() hook falls back to light when no dark key exists.
  radius: 18,
  radiusSm: 12,
  radiusLg: 28,
};

export default colors;
