import React from "react";
import { Image, ImageStyle, StyleProp } from "react-native";

const MARK = require("../assets/images/logo-mark.png");
const FULL = require("../assets/images/logo-full.png");

const MARK_RATIO = 547 / 544; // h / w
const FULL_RATIO = 676 / 619; // h / w

/** Plate-only FoodLoop mark. Transparent PNG — tint via `color`. */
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
      source={MARK}
      resizeMode="contain"
      tintColor={color}
      style={[{ width: size, height: size * MARK_RATIO }, style]}
    />
  );
}

/** Full FoodLoop lockup (plate + wordmark). Transparent PNG — tint via `color`. */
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
      source={FULL}
      resizeMode="contain"
      tintColor={color}
      style={[{ width, height: width * FULL_RATIO }, style]}
    />
  );
}
