/**
 * GlossarySheet — einheitliches Info-Icon (ⓘ) + erklärendes Bottom-Sheet.
 *
 * Verwendung:
 *   <InfoIcon glossaryId="hrv" />
 *   <InfoIcon glossaryId="biological_score" size={14} />
 *
 * Streng monochrom, Haptik, useReducedMotion-konform.
 */

import { Feather } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { getGlossaryEntry } from "@/lib/glossary";

// ─── Bottom-Sheet ─────────────────────────────────────────────────────────────
function GlossaryBottomSheet({
  glossaryId,
  onClose,
}: {
  glossaryId: string;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();

  const translateY = useSharedValue(reduce ? 0 : 320);
  const opacity = useSharedValue(0);

  const entry = getGlossaryEntry(glossaryId);

  React.useEffect(() => {
    opacity.value = withTiming(1, { duration: reduce ? 100 : 220, easing: Easing.out(Easing.cubic) });
    if (!reduce) {
      translateY.value = withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) });
    }
  }, []);

  const handleClose = useCallback(() => {
    opacity.value = withTiming(0, { duration: reduce ? 80 : 180, easing: Easing.in(Easing.cubic) }, (done) => {
      if (done) runOnJS(onClose)();
    });
    if (!reduce) {
      translateY.value = withTiming(320, { duration: 220, easing: Easing.in(Easing.cubic) });
    }
  }, [reduce, opacity, translateY, onClose]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Modal transparent animationType="none" onRequestClose={handleClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <Animated.View style={[styles.sheet, { backgroundColor: c.surface }, sheetStyle]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          {entry ? (
            <>
              <View style={styles.sheetHeader}>
                {entry.icon ? (
                  <View style={[styles.iconWrap, { backgroundColor: c.surfaceSunken }]}>
                    <Feather name={entry.icon as any} size={18} color={c.ink} />
                  </View>
                ) : null}
                <Text style={[styles.sheetTitle, { color: c.ink }]}>{entry.title}</Text>
              </View>
              <Text style={[styles.sheetBody, { color: c.secondary }]}>{entry.body}</Text>
            </>
          ) : (
            <Text style={[styles.sheetBody, { color: c.secondary }]}>Begriff nicht gefunden.</Text>
          )}
          <Pressable
            onPress={handleClose}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              styles.closeBtn,
              { borderColor: c.border, backgroundColor: c.surfaceSunken },
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text style={[styles.closeBtnText, { color: c.ink }]}>Schließen</Text>
          </Pressable>
          <View style={{ height: insets.bottom + 8 }} />
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

// ─── Info Icon ────────────────────────────────────────────────────────────────
export function InfoIcon({
  glossaryId,
  size = 14,
}: {
  glossaryId: string;
  size?: number;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);

  const handlePress = useCallback(() => {
    tapFeedback();
    setOpen(true);
  }, []);

  return (
    <>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel="Begriff erklären"
        hitSlop={8}
        style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }]}
      >
        <View
          style={[
            styles.infoCircle,
            {
              width: size + 8,
              height: size + 8,
              borderRadius: (size + 8) / 2,
              borderColor: c.border,
              backgroundColor: c.surfaceSunken,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: size - 1,
              color: c.secondary,
              lineHeight: size + 2,
            }}
          >
            i
          </Text>
        </View>
      </Pressable>
      {open ? (
        <GlossaryBottomSheet
          glossaryId={glossaryId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: "rgba(0,0,0,0.36)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 14,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 10,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 20,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: -0.3,
    flex: 1,
  },
  sheetBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 23,
    marginBottom: 24,
  },
  closeBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: "center",
  },
  closeBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  infoCircle: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
});
