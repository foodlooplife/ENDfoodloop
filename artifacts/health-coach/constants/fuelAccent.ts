// Scoped accent palette for the FoodLoop Fuel calorie/photo-scan experience.
// Intentionally NOT part of constants/colors.ts (which stays strictly monochrome).
// These tokens are used ONLY inside the Fuel home-card and photo-scan overlay to
// match the approved colorful reference design — same pattern as
// constants/connectAccent.ts for the Connect-booking exception.

export const FUEL_ACCENT = {
  // Calorie/progress ring + protein macro
  green: "#3F8F5C",
  greenSoft: "rgba(63,143,92,0.14)",
  // Carbohydrates
  orange: "#D97A3D",
  orangeSoft: "rgba(217,122,61,0.14)",
  // Fat
  purple: "#8B6FB3",
  purpleSoft: "rgba(139,111,179,0.14)",
  // Scan-CTA gradient tones
  scanFrom: "#E08A44",
  scanTo: "#C96A2C",
  // Full-screen camera scan overlay
  scrimTop: "rgba(0,0,0,0.05)",
  scrimBottom: "rgba(0,0,0,0.75)",
  cardBg: "rgba(20,18,16,0.92)",
};
