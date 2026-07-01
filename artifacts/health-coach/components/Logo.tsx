import React from "react";
import { Image, ImageStyle, StyleProp } from "react-native";

const LOGO = require("../assets/images/logo-full.png");

// Complete FoodLoop logo (plate icon + wordmark), 679×643 px
const LOGO_RATIO = 643 / 679; // h / w ≈ 0.947

/** Complete FoodLoop logo (plate + wordmark). Transparent PNG — tint via `color`. */
export function LogoMark({
  size = 28,
  color,
  style,
}: {
  size?: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={LOGO}
      resizeMode="contain"
      tintColor={color}
      style={[{ width: size, height: size * LOGO_RATIO }, style]}
    />
  );
}

/** Complete FoodLoop logo (plate + wordmark). Transparent PNG — tint via `color`. */
export function LogoFull({
  width = 160,
  color,
  style,
}: {
  width?: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={LOGO}
      resizeMode="contain"
      tintColor={color}
      style={[{ width, height: width * LOGO_RATIO }, style]}
    />
  );
}
