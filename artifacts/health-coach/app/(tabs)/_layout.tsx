import { BlurView } from "expo-blur";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Redirect, Tabs } from "expo-router";
import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { QuickAddFAB } from "@/components/QuickAddFAB";

function CartBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <View
      style={{
        position: "absolute",
        top: -4,
        right: -6,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: "#000",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 3,
      }}
    >
      <Text style={{ color: "#fff", fontSize: 10, fontFamily: "Inter_600SemiBold", lineHeight: 14 }}>
        {count > 99 ? "99+" : count}
      </Text>
    </View>
  );
}

function NativeTabLayout() {
  const { cart } = useFoodLoop();
  const cartCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.qty, 0),
    [cart],
  );

  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <Icon sf={{ default: "house", selected: "house.fill" }} />
        <Label>Home</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="loop">
        <Icon sf={{ default: "circle.grid.2x2", selected: "circle.grid.2x2.fill" }} />
        <Label>Loop</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="discover">
        <Icon sf={{ default: "person.2", selected: "person.2.fill" }} />
        <Label>Connect</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="coach">
        <Icon sf={{ default: "sparkles", selected: "sparkles" }} />
        <Label>Coach</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="shop">
        <View style={{ position: "relative" }}>
          <Icon sf={{ default: "bag", selected: "bag.fill" }} />
          <CartBadge count={cartCount} />
        </View>
        <Label>Shop</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const colors = useColors();
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { cart } = useFoodLoop();
  const cartCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.qty, 0),
    [cart],
  );

  const icon = (
    sf: string,
    feather: React.ComponentProps<typeof Feather>["name"],
    color: string,
  ) =>
    isIOS ? (
      <SymbolView name={sf as any} tintColor={color} size={22} />
    ) : (
      <Feather name={feather} size={22} color={color} />
    );

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.tertiary,
        headerShown: false,
        tabBarLabelStyle: { fontFamily: "Inter_500Medium", fontSize: 11 },
        tabBarStyle: {
          position: "absolute",
          backgroundColor: isIOS ? "transparent" : colors.surface,
          borderTopWidth: isWeb ? 1 : 0,
          borderTopColor: colors.border,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView intensity={100} tint="light" style={StyleSheet.absoluteFill} />
          ) : isWeb ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surfaceTranslucent }]} />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => icon("house", "home", color),
        }}
      />
      <Tabs.Screen
        name="loop"
        options={{
          title: "Loop",
          tabBarIcon: ({ color }) => icon("circle.grid.2x2", "layers", color),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: "Connect",
          tabBarIcon: ({ color }) => icon("person.2", "users", color),
        }}
      />
      <Tabs.Screen
        name="coach"
        options={{
          title: "Coach",
          tabBarIcon: ({ color }) => icon("sparkles", "message-circle", color),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: "Shop",
          tabBarIcon: ({ color }) => icon("bag", "shopping-bag", color),
          tabBarBadge: cartCount > 0 ? cartCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.ink,
            color: colors.surface,
            fontSize: 10,
            fontFamily: "Inter_600SemiBold",
            minWidth: 16,
            height: 16,
            borderRadius: 8,
          },
        }}
      />
      <Tabs.Screen name="profile" options={{ href: null }} />
      <Tabs.Screen name="pillars" options={{ href: null }} />
      <Tabs.Screen name="community" options={{ href: null }} />
    </Tabs>
  );
}

export default function TabLayout() {
  const { hydrated, onboarded } = useFoodLoop();

  if (!hydrated) return null;
  if (!onboarded) return <Redirect href="/onboarding" />;

  if (isLiquidGlassAvailable()) {
    return (
      <View style={{ flex: 1 }}>
        <NativeTabLayout />
        <QuickAddFAB />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ClassicTabLayout />
      <QuickAddFAB />
    </View>
  );
}
