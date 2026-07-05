// Scoped accent palette for the FoodLoop Fuel calorie/photo-scan experience.
// Historically a colorful exception (green/orange/purple macros); per user
// request, reverted to strict monochrome while KEEPING the layout (progress
// ring, macro bars, scan CTA, detected-food chips). Each former hue now maps
// to a distinct grayscale shade so macros stay visually distinguishable by
// shade only — matches constants/colors.ts semantics without importing it
// directly, so Fuel-specific components can still reference FUEL_ACCENT.*
// unchanged. Used ONLY inside the Fuel home-card and photo-scan overlay.

export const FUEL_ACCENT = {
  // Calorie/progress ring + protein macro
  green: "#1D1D1F",
  greenSoft: "rgba(29,29,31,0.12)",
  // Carbohydrates
  orange: "#6E6E73",
  orangeSoft: "rgba(110,110,115,0.14)",
  // Fat
  purple: "#48484A",
  purpleSoft: "rgba(72,72,74,0.14)",
  // Scan-CTA gradient tones
  scanFrom: "#3A3A3C",
  scanTo: "#1D1D1F",
  // Full-screen camera scan overlay
  scrimTop: "rgba(0,0,0,0.05)",
  scrimBottom: "rgba(0,0,0,0.75)",
  cardBg: "rgba(20,18,16,0.92)",
};
