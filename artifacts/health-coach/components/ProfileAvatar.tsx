import React from "react";
import { Image, StyleSheet, Text, View, type ViewStyle } from "react-native";

import { useColors } from "@/hooks/useColors";

interface ProfileAvatarProps {
  imageUri?: string;
  initials: string;
  size?: number;
  style?: ViewStyle;
}

/**
 * Circular avatar that shows a local profile photo when available,
 * falling back to an initials circle. Strictly monochrome.
 */
export function ProfileAvatar({
  imageUri,
  initials,
  size = 76,
  style,
}: ProfileAvatarProps) {
  const c = useColors();
  const radius = size / 2;
  const fontSize = size * 0.34;

  if (imageUri) {
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: radius,
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
          },
          style,
        ]}
      >
        <Image
          source={{ uri: imageUri }}
          style={{ width: size, height: size }}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: c.ink,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text
        style={{
          fontFamily: "Inter_700Bold",
          fontSize: fontSize,
          color: "#fff",
          includeFontPadding: false,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}
