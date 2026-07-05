import { BlurView } from "expo-blur";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Redirect, Tabs } from "expo-router";
import { Badge, Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { QuickAddFAB } from "@/components/QuickAddFAB";
import { tapFeedback } from "@/components/ui";
import { cartItemCount, classicCartBadge, nativeCartBadge } from "@/lib/cartBadge";


function NativeTabLayout() {
  const { cart, loopyBadgeCount } = useFoodLoop();
  const cartBadge = useMemo(() => nativeCartBadge(cartItemCount(cart)), [cart]);
  const twinBadge = useMemo(() => nativeCartBadge(loopyBadgeCount), [loopyBadgeCount]);

  // Twin sits in the MIDDLE of the bar. Coach is reached via the Twin screen.
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <Icon sf={{ default: "house", selected: "house.fill" }} />
        <Label>Heute</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="loop">
        <Icon sf={{ default: "circle.grid.2x2", selected: "circle.grid.2x2.fill" }} />
        <Label>Loop</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="twin">
        <Icon sf={{ default: "figure.stand", selected: "figure.stand" }} />
        <Badge hidden={twinBadge.hidden}>{twinBadge.label}</Badge>
        <Label>Zwilling</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="discover">
        <Icon sf={{ default: "person.2", selected: "person.2.fill" }} />
        <Label>Community</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="shop">
        <Icon sf={{ default: "bag", selected: "bag.fill" }} />
        <Badge hidden={cartBadge.hidden}>{cartBadge.label}</Badge>
        <Label>Shop</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} />
        <Label>Profil</Label>
      </NativeTabs.Trigger>
      {/* Not shown in the bottom bar, but registered so router.push("/(tabs)/coach")
          and router.push("/(tabs)/pillars") remain reachable (mirrors the
          `href: null` behaviour of ClassicTabLayout's Tabs.Screen entries). */}
      <NativeTabs.Trigger name="coach" hidden>
        <Icon sf={{ default: "message.fill", selected: "message.fill" }} />
        <Label>Coach</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="pillars" hidden>
        <Icon sf={{ default: "square.grid.2x2", selected: "square.grid.2x2.fill" }} />
        <Label>Pillars</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

// Elevated center button → Digital Twin (and, from there, the AI Coach chat).
function TwinCenterButton({
  onPress,
  onLongPress,
  accessibilityState,
  testID,
  colors,
  isIOS,
  loopyBadge,
}: {
  onPress?: (e: any) => void;
  onLongPress?: (e: any) => void;
  accessibilityState?: { selected?: boolean };
  testID?: string;
  colors: ReturnType<typeof useColors>;
  isIOS: boolean;
  loopyBadge: number;
}) {
  return (
    <View style={styles.centerWrap} pointerEvents="box-none">
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={tapFeedback}
        testID={testID}
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        accessibilityLabel="Digitaler Zwilling und AI Coach"
        style={[styles.centerBtn, { backgroundColor: colors.ink, borderColor: colors.surface }]}
      >
        {isIOS ? (
          <SymbolView name="figure.stand" tintColor={colors.surface} size={27} />
        ) : (
          <Feather name="user" size={25} color={colors.surface} />
        )}
        {/* Loopy new-pattern badge — shows count of unseen High-confidence patterns. */}
        {loopyBadge > 0 ? (
          <View
            style={[
              styles.centerBadge,
              styles.centerBadgeNumeric,
              { backgroundColor: colors.surface, borderColor: colors.ink },
            ]}
          >
            <Text style={[styles.centerBadgeText, { color: colors.ink }]}>
              {loopyBadge}
            </Text>
          </View>
        ) : (
          /* Subtle chat badge — signals the button also leads to the AI Coach. */
          <View
            style={[
              styles.centerBadge,
              { backgroundColor: colors.surface, borderColor: colors.ink },
            ]}
          >
            <Feather name="message-circle" size={10} color={colors.ink} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

function ClassicTabLayout() {
  const colors = useColors();
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { cart, loopyBadgeCount } = useFoodLoop();
  const cartBadge = useMemo(() => classicCartBadge(cartItemCount(cart)), [cart]);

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
          title: "Heute",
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
        name="twin"
        options={{
          title: "Zwilling",
          tabBarLabel: () => null,
          tabBarButton: (props) => (
            <TwinCenterButton
              onPress={props.onPress}
              onLongPress={props.onLongPress ?? undefined}
              accessibilityState={props.accessibilityState}
              testID={props.testID}
              colors={colors}
              isIOS={isIOS}
              loopyBadge={loopyBadgeCount}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: "Community",
          tabBarIcon: ({ color }) => icon("person.2", "users", color),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: "Shop",
          tabBarIcon: ({ color }) => icon("bag", "shopping-bag", color),
          tabBarBadge: cartBadge,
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
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profil",
          tabBarIcon: ({ color }) => icon("person.crop.circle", "user", color),
        }}
      />
      <Tabs.Screen name="coach" options={{ href: null }} />
      <Tabs.Screen name="pillars" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  centerBtn: {
    top: -16,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  centerBadge: {
    position: "absolute",
    right: -1,
    bottom: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  centerBadgeNumeric: {
    right: -3,
    top: -3,
    bottom: undefined,
    width: 20,
    height: 20,
  },
  centerBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    lineHeight: 18,
    textAlign: "center",
  },
});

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
