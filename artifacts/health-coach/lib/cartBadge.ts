import { CartLine } from "./types";

/** Total number of items in the cart (sum of all line quantities). */
export function cartItemCount(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + line.qty, 0);
}

/** Native tab badge (expo-router/unstable-native-tabs): hidden when empty, "99+" overflow. */
export function nativeCartBadge(count: number): { hidden: boolean; label: string } {
  return { hidden: count === 0, label: count > 99 ? "99+" : String(count) };
}

/** Classic tab badge (tabBarBadge prop): a number when non-empty, otherwise undefined to hide it. */
export function classicCartBadge(count: number): number | undefined {
  return count > 0 ? count : undefined;
}
