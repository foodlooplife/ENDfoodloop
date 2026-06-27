import colors from "@/constants/colors";

/**
 * Returns the FoodLoop design tokens plus scheme-independent values
 * (radii). FoodLoop ships a single light identity, so this always
 * returns the light palette.
 */
export function useColors() {
  return {
    ...colors.light,
    radius: colors.radius,
    radiusSm: colors.radiusSm,
    radiusLg: colors.radiusLg,
  };
}

export type AppColors = ReturnType<typeof useColors>;
