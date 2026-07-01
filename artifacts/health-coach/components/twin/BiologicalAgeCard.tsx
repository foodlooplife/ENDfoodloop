// FoodLoop — Biologisches Alter Karte
//
// Zeigt das biologische Alter prominent auf dem Twin-Tab.
// Streng monochrom (g1–g7), keine neuen Farbtokens.
// Wenn chronologicalAge null (kein Geburtstag gesetzt):
//   → Zeigt nur den Delta-Wert als Hauptzahl, kein Altersvergleich-Claim.
// Wenn chronologicalAge bekannt:
//   → Große biologische Alters-Zahl + Delta-Badge ("4 Jahre jünger").

import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useId } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Defs, LinearGradient, Polyline, Stop } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import type { BiologicalAgeResult } from "@/lib/biologicalAge";

interface Props {
  result: BiologicalAgeResult;
}

// ─────────────────────────────────────────────────────────────────────────────
// Sparkline (90-day trend)
// ─────────────────────────────────────────────────────────────────────────────
function Sparkline({
  trend,
  width,
  height,
}: {
  trend: { date: string; biologicalAge: number }[];
  width: number;
  height: number;
}) {
  const c = useColors();
  const gradId = useId().replace(/:/g, "g");

  if (trend.length < 2) return null;

  const vals = trend.map((p) => p.biologicalAge);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const range = maxV - minV || 1;

  const pad = { top: 6, bottom: 6, left: 2, right: 2 };
  const w = width - pad.left - pad.right;
  const h = height - pad.top - pad.bottom;

  const points = vals
    .map((v, i) => {
      const x = pad.left + (i / (vals.length - 1)) * w;
      const y = pad.top + ((maxV - v) / range) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={c.g3} stopOpacity="0.18" />
          <Stop offset="100%" stopColor={c.g3} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Polyline
        points={points}
        fill="none"
        stroke={c.g3}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main card
// ─────────────────────────────────────────────────────────────────────────────
export function BiologicalAgeCard({ result }: Props) {
  const c = useColors();
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const sparkW = screenWidth - 32 - 36;

  const {
    biologicalAge,
    chronologicalAge,
    delta,
    dominantFactor,
    trend90d,
  } = result;

  const hasAge = chronologicalAge != null;

  // Delta display — only meaningful when chronological age is known
  const roundedDeltaAbs = Math.abs(Math.round(delta));
  const isYounger = delta < -0.5;
  const isOlder = delta > 0.5;
  const isNeutral = !isYounger && !isOlder;

  const deltaLabel = isYounger
    ? `${roundedDeltaAbs} ${roundedDeltaAbs === 1 ? "Jahr" : "Jahre"} jünger`
    : isOlder
      ? `${roundedDeltaAbs} ${roundedDeltaAbs === 1 ? "Jahr" : "Jahre"} älter`
      : "Im chronologischen Bereich";

  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderRadius: 22,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        padding: 20,
        gap: 14,
      }}
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            backgroundColor: c.surfaceSunken,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Feather name="clock" size={15} color={c.ink} />
        </View>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 14,
            color: c.ink,
            flex: 1,
            letterSpacing: -0.1,
          }}
        >
          Biologisches Alter
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 10,
            color: c.g5,
          }}
        >
          Loopy
        </Text>
      </View>

      {/* ── Alter-Anzeige ───────────────────────────────────────────────────── */}
      {hasAge ? (
        /* Bekanntes Alter: große Zahl + Delta-Badge */
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 14 }}>
          {/* Biologisches Alter — große Zahl */}
          <View style={{ alignItems: "flex-start" }}>
            <Text
              style={{
                fontFamily: "Inter_700Bold",
                fontSize: 72,
                color: c.ink,
                lineHeight: 72,
                letterSpacing: -3,
              }}
              accessibilityLabel={`Biologisches Alter: ${biologicalAge} Jahre`}
            >
              {biologicalAge}
            </Text>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12,
                color: c.tertiary,
                marginTop: 2,
              }}
            >
              Jahre biologisch
            </Text>
          </View>

          {/* Trennlinie */}
          <View
            style={{
              width: StyleSheet.hairlineWidth,
              height: 60,
              backgroundColor: c.border,
              marginBottom: 14,
            }}
          />

          {/* Delta + chronologisches Alter */}
          <View style={{ flex: 1, gap: 6, paddingBottom: 14 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                alignSelf: "flex-start",
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: c.surfaceSunken,
                borderWidth: 1,
                borderColor: isNeutral ? c.border : c.g5,
              }}
            >
              <Feather
                name={isYounger ? "trending-down" : isOlder ? "trending-up" : "minus"}
                size={11}
                color={c.ink}
              />
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 12,
                  color: c.ink,
                }}
              >
                {deltaLabel}
              </Text>
            </View>

            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12,
                color: c.secondary,
              }}
            >
              Chronologisch: {chronologicalAge} Jahre
            </Text>
          </View>
        </View>
      ) : (
        /* Kein Geburtstag: tippbarer CTA → Profil */
        <Pressable
          onPress={() => router.push("/(tabs)/profile")}
          accessibilityRole="button"
          accessibilityLabel="Geburtstag im Profil eintragen"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            backgroundColor: c.surfaceSunken,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 12,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Feather name="user" size={14} color={c.g4} />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 13,
                color: c.ink,
                marginBottom: 2,
              }}
            >
              Geburtstag eintragen
            </Text>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12,
                color: c.secondary,
                lineHeight: 17,
              }}
            >
              Um dein biologisches Alter im Vergleich zu deinem tatsächlichen
              Alter zu sehen, trage deinen Geburtstag in deinem Profil ein.
            </Text>
          </View>
          <Feather name="chevron-right" size={14} color={c.g5} />
        </Pressable>
      )}

      {/* ── Loopy-Statement ─────────────────────────────────────────────────── */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 8,
          backgroundColor: c.surfaceSunken,
          borderRadius: 14,
          paddingHorizontal: 13,
          paddingVertical: 10,
        }}
      >
        <Feather
          name="message-circle"
          size={13}
          color={c.g4}
          style={{ marginTop: 1 }}
        />
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 19,
            flex: 1,
          }}
        >
          {dominantFactor.statement}
        </Text>
      </View>

      {/* ── 90-Tage-Sparkline (nur wenn Alter bekannt und genug Datenpunkte) ── */}
      {hasAge && trend90d.length >= 2 && (
        <View style={{ gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 10,
                color: c.tertiary,
                letterSpacing: 0.8,
              }}
            >
              VERLAUF 90 TAGE
            </Text>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 10,
                  color: c.tertiary,
                }}
              >
                {trend90d[0].biologicalAge}
              </Text>
              <View
                style={{ width: 20, height: 1, backgroundColor: c.g6 }}
              />
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 10,
                  color: c.tertiary,
                }}
              >
                {trend90d[trend90d.length - 1].biologicalAge}
              </Text>
            </View>
          </View>
          <Sparkline trend={trend90d} width={sparkW} height={44} />
        </View>
      )}

      {/* ── Disclaimer ─────────────────────────────────────────────────────── */}
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 10,
          color: c.g6,
          lineHeight: 14,
        }}
      >
        Rechnerisch aus HRV, Schlaf, Bewegungslast und Ernährungs-Adherence —
        kein medizinischer Anspruch.
      </Text>
    </View>
  );
}
