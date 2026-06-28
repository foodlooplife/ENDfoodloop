// FoodLoop "Whoop-style" data-visualization system — strictly MONOCHROME.
//
// A small, reusable set of calm, data-intelligent indicators used across the
// hero surfaces (Today + Score-Detail). Hierarchy is carried by shade + weight
// only (grayscale ramp g1–g7), never hue. Everything is deterministic: each
// component purely renders the numeric props it is given; nothing here invents
// metrics or touches the score. Reduced-motion is respected throughout.

import React, { useEffect, useMemo, useState } from "react";
import { LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Line,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { withAlpha } from "@/components/ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// ── shared band model ───────────────────────────────────────────────────────
// The five score categories as monochrome bands. Light = low vitality, dark =
// peak, matching the orb's liquid ramp and the engine's categoryOf() cuts
// (Low<40, Caution<60, Balanced<75, Strong<90, Peak).

type Band = { max: number; label: string; shadeKey: "g7" | "g6" | "g4" | "g2" | "ink" };

const BANDS: Band[] = [
  { max: 40, label: "Niedrig", shadeKey: "g7" },
  { max: 60, label: "Vorsicht", shadeKey: "g6" },
  { max: 75, label: "Ausgewogen", shadeKey: "g4" },
  { max: 90, label: "Stark", shadeKey: "g2" },
  { max: 100, label: "Spitze", shadeKey: "ink" },
];

function bandFor(v: number): Band {
  return BANDS.find((b) => v < b.max) ?? BANDS[BANDS.length - 1];
}

function nextThreshold(v: number): { label: string; from: number } | null {
  const idx = BANDS.findIndex((b) => v < b.max);
  if (idx < 0 || idx >= BANDS.length - 1) return null;
  const next = BANDS[idx + 1];
  return { label: next.label, from: BANDS[idx].max };
}

// Polar helper: angle measured from the top, clockwise (degrees).
function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

// ════════════════════════════════════════════════════════════════════════════
// BandedArc — a 270° gauge with five grayscale status bands and an animated
// marker that sweeps to the current value. The iconic "where do I sit today"
// readout, reinterpreted in pure monochrome.
// ════════════════════════════════════════════════════════════════════════════

export function BandedArc({
  value,
  size = 200,
  thickness = 14,
  caption,
}: {
  value: number;
  size?: number;
  thickness?: number;
  caption?: string;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(100, value));
  const band = bandFor(v);
  const next = nextThreshold(v);

  const shades: Record<Band["shadeKey"], string> = {
    g7: c.g7,
    g6: c.g6,
    g4: c.g4,
    g2: c.g2,
    ink: c.ink,
  };

  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - thickness / 2 - 2;
  const SWEEP = 270;
  const START = -135; // bottom-left
  const valueToDeg = (val: number) => START + (val / 100) * SWEEP;

  // Band arc segments (clockwise), with a hair of separation between them.
  const segments = useMemo(() => {
    const out: { d: string; shade: string }[] = [];
    let prevMax = 0;
    for (const b of BANDS) {
      const a1 = valueToDeg(prevMax) + (prevMax === 0 ? 0 : 1.2);
      const a2 = valueToDeg(b.max) - (b.max === 100 ? 0 : 1.2);
      const p1 = polar(cx, cy, r, a1);
      const p2 = polar(cx, cy, r, a2);
      const large = a2 - a1 > 180 ? 1 : 0;
      out.push({
        d: `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
        shade: shades[b.shadeKey],
      });
      prevMax = b.max;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, thickness, c.ink]);

  // Animated marker sweep.
  const prog = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    prog.value = reduce
      ? 1
      : withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [v, reduce, prog]);

  const targetDeg = valueToDeg(v);
  const markerProps = useAnimatedProps(() => {
    "worklet";
    const deg = START + prog.value * (targetDeg - START);
    const rad = (deg * Math.PI) / 180;
    return {
      cx: cx + r * Math.sin(rad),
      cy: cy - r * Math.cos(rad),
    };
  });

  // Count-up number.
  const [shown, setShown] = useState(reduce ? v : 0);
  useEffect(() => {
    if (reduce) {
      setShown(v);
      return;
    }
    let raf: number;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 1100);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(v * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [v, reduce]);

  return (
    <View style={{ width: size, alignItems: "center" }}>
      <View style={{ width: size, height: size * 0.82 }}>
        <Svg width={size} height={size}>
          {segments.map((s, i) => (
            <Path
              key={i}
              d={s.d}
              stroke={s.shade}
              strokeWidth={thickness}
              strokeLinecap="round"
              fill="none"
            />
          ))}
          {/* marker halo + dot */}
          <AnimatedCircle animatedProps={markerProps} r={thickness * 0.86} fill={c.surface} />
          <AnimatedCircle animatedProps={markerProps} r={thickness * 0.52} fill={c.ink} />
        </Svg>

        {/* Center readout (overlaid) */}
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: size * 0.26, color: c.ink, letterSpacing: -1 }}>
            {shown}
          </Text>
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: Math.max(11, size * 0.058),
              color: c.secondary,
              letterSpacing: 1.4,
              marginTop: 2,
            }}
          >
            {band.label.toUpperCase()}
          </Text>
        </View>
      </View>

      {caption ? (
        <Text style={[vizStyles.arcCaption, { color: c.tertiary }]}>{caption}</Text>
      ) : next ? (
        <Text style={[vizStyles.arcCaption, { color: c.tertiary }]}>
          Nächste Stufe: {next.label} ab {next.from}
        </Text>
      ) : (
        <Text style={[vizStyles.arcCaption, { color: c.tertiary }]}>Höchste Stufe erreicht</Text>
      )}
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// BaselineTrend — a trend line over a shaded "Normalbereich" corridor (mean ±
// mean-absolute-deviation), with an average reference line and an emphasized
// "today" marker. The Whoop/Oura signature: you instantly see whether today
// sits inside, above or below your typical range.
// ════════════════════════════════════════════════════════════════════════════

const TREND_PAD_TOP = 16;
const TREND_PAD_BOTTOM = 14;

export function BaselineTrend({
  data,
  height = 150,
  showCorridor = true,
}: {
  data: { date: string; total: number }[];
  height?: number;
  showCorridor?: boolean;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = { area: `trendArea_${uid}` };

  const model = useMemo(() => {
    const vals = data.map((d) => d.total);
    if (!vals.length) return null;
    const mean = vals.reduce((s, x) => s + x, 0) / vals.length;
    const mad = vals.reduce((s, x) => s + Math.abs(x - mean), 0) / vals.length;
    const dev = Math.max(2, mad);
    return {
      mean,
      corridorLo: Math.max(0, mean - dev),
      corridorHi: Math.min(100, mean + dev),
      min: Math.min(...vals),
      max: Math.max(...vals),
    };
  }, [data]);

  const geom = useMemo(() => {
    if (width <= 0 || data.length === 0 || !model) return null;
    const lo = Math.max(0, Math.min(model.min, model.corridorLo) - 6);
    const hi = Math.min(100, Math.max(model.max, model.corridorHi) + 6);
    const span = Math.max(1, hi - lo);
    const innerH = height - TREND_PAD_TOP - TREND_PAD_BOTTOM;
    const x = (i: number) => (data.length === 1 ? width / 2 : (i / (data.length - 1)) * width);
    const y = (val: number) => TREND_PAD_TOP + (1 - (val - lo) / span) * innerH;

    const pts = data.map((d, i) => ({ x: x(i), y: y(d.total) }));
    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${height - TREND_PAD_BOTTOM} L ${pts[0].x.toFixed(1)} ${height - TREND_PAD_BOTTOM} Z`;
    return {
      line,
      area,
      last: pts[pts.length - 1],
      meanY: y(model.mean),
      corridorTopY: y(model.corridorHi),
      corridorBotY: y(model.corridorLo),
    };
  }, [width, data, model, height]);

  // Reveal animation: the line draws in / the today dot pulses on mount.
  const reveal = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    reveal.value = reduce ? 1 : withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [reduce, reveal, data]);
  const dotProps = useAnimatedProps(() => ({ opacity: reveal.value, r: 4.5 * reveal.value }));
  const haloProps = useAnimatedProps(() => ({ opacity: 0.14 * reveal.value, r: 9 * reveal.value }));

  const lastVal = data.length ? data[data.length - 1].total : 0;
  const corridorTxt = model
    ? `Normalbereich ${Math.round(model.corridorLo)}–${Math.round(model.corridorHi)}`
    : "";

  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {geom ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={id.area} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.ink} stopOpacity={0.1} />
                <Stop offset="1" stopColor={c.ink} stopOpacity={0.01} />
              </LinearGradient>
            </Defs>

            {/* Baseline corridor band */}
            {showCorridor ? (
              <>
                <Rect
                  x={0}
                  y={geom.corridorTopY}
                  width={width}
                  height={Math.max(0, geom.corridorBotY - geom.corridorTopY)}
                  fill={withAlpha(c.ink, 0.05)}
                />
                <Line x1={0} y1={geom.corridorTopY} x2={width} y2={geom.corridorTopY} stroke={c.border} strokeWidth={1} />
                <Line x1={0} y1={geom.corridorBotY} x2={width} y2={geom.corridorBotY} stroke={c.border} strokeWidth={1} />
              </>
            ) : null}

            {/* Average reference line */}
            <Line
              x1={0}
              y1={geom.meanY}
              x2={width}
              y2={geom.meanY}
              stroke={c.tertiary}
              strokeWidth={1}
              strokeDasharray="4 5"
            />

            {/* Trend area + line */}
            <Path d={geom.area} fill={`url(#${id.area})`} />
            <Path
              d={geom.line}
              stroke={c.ink}
              strokeWidth={2.5}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Today marker */}
            <AnimatedCircle cx={geom.last.x} cy={geom.last.y} fill={withAlpha(c.ink, 1)} animatedProps={haloProps} />
            <AnimatedCircle cx={geom.last.x} cy={geom.last.y} fill={c.ink} animatedProps={dotProps} />
          </Svg>
        ) : null}
      </View>

      {showCorridor && model ? (
        <View style={vizStyles.corridorLegend}>
          <View style={[vizStyles.corridorSwatch, { backgroundColor: withAlpha(c.ink, 0.08), borderColor: c.border }]} />
          <Text style={[vizStyles.corridorText, { color: c.tertiary }]}>{corridorTxt}</Text>
          <View style={{ flex: 1 }} />
          <Text style={[vizStyles.corridorText, { color: c.secondary }]}>
            Heute {Math.round(lastVal)}
            {lastVal > model.corridorHi
              ? " · über Baseline"
              : lastVal < model.corridorLo
              ? " · unter Baseline"
              : " · im Normalbereich"}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// BandedBar — a thin horizontal track split into grayscale status zones with a
// marker at the current value. Reads the "Lage" (where a pillar sits) at a
// glance without any hue. Used for the Today pillar readout.
// ════════════════════════════════════════════════════════════════════════════

export function BandedBar({
  value,
  height = 8,
}: {
  value: number;
  height?: number;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(100, value));

  // Three calm zones: needs attention / building / strong.
  const zones = [
    { upto: 55, shade: c.g7 },
    { upto: 70, shade: c.g5 },
    { upto: 100, shade: c.g3 },
  ];

  const p = useSharedValue(reduce ? v : 0);
  useEffect(() => {
    p.value = reduce ? v : withTiming(v, { duration: 850, easing: Easing.out(Easing.cubic) });
  }, [v, reduce, p]);
  const markerStyle = useAnimatedStyle(() => ({ left: `${p.value}%` }));

  return (
    <View style={[vizStyles.bandTrack, { height }]}>
      {zones.map((z, i) => {
        const prev = i === 0 ? 0 : zones[i - 1].upto;
        return (
          <View
            key={i}
            style={{ width: `${z.upto - prev}%`, backgroundColor: z.shade, height: "100%" }}
          />
        );
      })}
      <Animated.View style={[vizStyles.bandMarker, { backgroundColor: c.ink }, markerStyle]} />
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// MetricCorridor — the generalized Whoop-style baseline corridor for any raw
// metric (HRV ms, resting HR, training load, mental load, 1–5 ratings). Same
// visual language as BaselineTrend — shaded "Normalbereich", dashed average,
// trend line, emphasized today marker — but unit-aware and not clamped to a
// 0–100 score domain. Deterministic: it only renders the numbers it is given.
// ════════════════════════════════════════════════════════════════════════════

const COR_PAD_TOP = 14;
const COR_PAD_BOTTOM = 12;

export function MetricCorridor({
  data,
  unit,
  height = 128,
  domain,
  precision = 0,
  caption,
}: {
  data: number[];
  unit?: string;
  height?: number;
  domain?: [number, number];
  precision?: number;
  caption?: string;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const gid = `corArea_${uid}`;

  const fmt = (v: number) =>
    precision > 0 ? v.toFixed(precision).replace(".", ",") : String(Math.round(v));

  const model = useMemo(() => {
    if (!data.length) return null;
    const meanV = data.reduce((s, x) => s + x, 0) / data.length;
    const mad = data.reduce((s, x) => s + Math.abs(x - meanV), 0) / data.length;
    const spread = Math.max(...data) - Math.min(...data);
    const dev = Math.max(mad, spread * 0.08, 1e-6);
    const domLo = domain ? domain[0] : 0;
    const domHi = domain ? domain[1] : Infinity;
    return {
      mean: meanV,
      corridorLo: Math.max(domLo, meanV - dev),
      corridorHi: Math.min(domHi, meanV + dev),
      min: Math.min(...data),
      max: Math.max(...data),
      domLo,
    };
  }, [data, domain]);

  const geom = useMemo(() => {
    if (width <= 0 || !model || data.length === 0) return null;
    let axLo: number;
    let axHi: number;
    if (domain) {
      axLo = domain[0];
      axHi = domain[1];
    } else {
      const lo = Math.min(model.min, model.corridorLo);
      const hi = Math.max(model.max, model.corridorHi);
      const pad = Math.max((hi - lo) * 0.16, 1e-6);
      axLo = Math.max(model.domLo, lo - pad);
      axHi = hi + pad;
    }
    const span = Math.max(1e-6, axHi - axLo);
    const innerH = height - COR_PAD_TOP - COR_PAD_BOTTOM;
    const x = (i: number) => (data.length === 1 ? width / 2 : (i / (data.length - 1)) * width);
    const y = (v: number) => COR_PAD_TOP + (1 - (v - axLo) / span) * innerH;
    const pts = data.map((v, i) => ({ x: x(i), y: y(v) }));
    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${height - COR_PAD_BOTTOM} L ${pts[0].x.toFixed(1)} ${height - COR_PAD_BOTTOM} Z`;
    return {
      line,
      area,
      last: pts[pts.length - 1],
      meanY: y(model.mean),
      corridorTopY: y(model.corridorHi),
      corridorBotY: y(model.corridorLo),
    };
  }, [width, model, data, height, domain]);

  const reveal = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    reveal.value = reduce ? 1 : withTiming(1, { duration: 850, easing: Easing.out(Easing.cubic) });
  }, [reduce, reveal, data]);
  const dotProps = useAnimatedProps(() => ({ opacity: reveal.value, r: 4 * reveal.value }));
  const haloProps = useAnimatedProps(() => ({ opacity: 0.13 * reveal.value, r: 8 * reveal.value }));

  const last = data.length ? data[data.length - 1] : 0;
  const position = model
    ? last > model.corridorHi
      ? "über Baseline"
      : last < model.corridorLo
        ? "unter Baseline"
        : "im Normalbereich"
    : "";
  const u = unit ? ` ${unit}` : "";

  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {geom ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.ink} stopOpacity={0.1} />
                <Stop offset="1" stopColor={c.ink} stopOpacity={0.01} />
              </LinearGradient>
            </Defs>

            <Rect
              x={0}
              y={geom.corridorTopY}
              width={width}
              height={Math.max(0, geom.corridorBotY - geom.corridorTopY)}
              fill={withAlpha(c.ink, 0.05)}
            />
            <Line x1={0} y1={geom.corridorTopY} x2={width} y2={geom.corridorTopY} stroke={c.border} strokeWidth={1} />
            <Line x1={0} y1={geom.corridorBotY} x2={width} y2={geom.corridorBotY} stroke={c.border} strokeWidth={1} />

            <Line
              x1={0}
              y1={geom.meanY}
              x2={width}
              y2={geom.meanY}
              stroke={c.tertiary}
              strokeWidth={1}
              strokeDasharray="4 5"
            />

            <Path d={geom.area} fill={`url(#${gid})`} />
            <Path
              d={geom.line}
              stroke={c.ink}
              strokeWidth={2.5}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            <AnimatedCircle cx={geom.last.x} cy={geom.last.y} fill={c.ink} animatedProps={haloProps} />
            <AnimatedCircle cx={geom.last.x} cy={geom.last.y} fill={c.ink} animatedProps={dotProps} />
          </Svg>
        ) : null}
      </View>

      {model ? (
        <View style={vizStyles.corridorLegend}>
          <View style={[vizStyles.corridorSwatch, { backgroundColor: withAlpha(c.ink, 0.08), borderColor: c.border }]} />
          <Text style={[vizStyles.corridorText, { color: c.tertiary }]}>
            {caption ?? `Normalbereich ${fmt(model.corridorLo)}–${fmt(model.corridorHi)}${u}`}
          </Text>
          <View style={{ flex: 1 }} />
          <Text style={[vizStyles.corridorText, { color: c.secondary }]}>
            Heute {fmt(last)}
            {u} · {position}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// ZoneScale — horizontal range corridors on one shared axis (HR zones). Each
// row is a band spanning its [lo, hi] on the common min–max scale; the
// grayscale shade deepens with intensity. Replaces flat zone lists with the
// same corridor language used everywhere else.
// ════════════════════════════════════════════════════════════════════════════

export function ZoneScale({
  min,
  max,
  rows,
}: {
  min: number;
  max: number;
  rows: { label: string; lo: number; hi: number; valueText?: string }[];
}) {
  const c = useColors();
  const span = Math.max(1e-6, max - min);
  const ramp = [c.g6, c.g5, c.g4, c.g2, c.ink];
  return (
    <View style={{ gap: 11 }}>
      {rows.map((r, i) => {
        const left = Math.max(0, Math.min(100, ((r.lo - min) / span) * 100));
        const w = Math.max(2, Math.min(100 - left, ((r.hi - r.lo) / span) * 100));
        const idx =
          rows.length <= 1
            ? ramp.length - 1
            : Math.round((i / (rows.length - 1)) * (ramp.length - 1));
        const shade = ramp[Math.min(ramp.length - 1, idx)];
        return (
          <View key={r.label}>
            <View style={vizStyles.zoneHead}>
              <Text style={[vizStyles.zoneLabel, { color: c.ink }]} numberOfLines={1}>
                {r.label}
              </Text>
              {r.valueText ? (
                <Text style={[vizStyles.zoneVal, { color: c.secondary }]}>{r.valueText}</Text>
              ) : null}
            </View>
            <View style={[vizStyles.zoneTrack, { backgroundColor: c.surfaceSunken }]}>
              <View
                style={{
                  position: "absolute",
                  left: `${left}%`,
                  width: `${w}%`,
                  top: 0,
                  bottom: 0,
                  backgroundColor: shade,
                  borderRadius: 999,
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// TargetBand — Soll/Ist expressed as a band, not a fill bar. A 0–scaleMax %
// axis with a highlighted "Ziel" corridor, a 100 % target tick and a marker at
// the current value. Removes the calorie-counter progress-bar optic for macros
// and micronutrients while staying strictly monochrome.
// ════════════════════════════════════════════════════════════════════════════

export function TargetBand({
  label,
  valueText,
  pct,
  goodFrom = 85,
  goodTo = 110,
  scaleMax = 150,
}: {
  label: string;
  valueText: string;
  pct: number;
  goodFrom?: number;
  goodTo?: number;
  scaleMax?: number;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const clampedPct = Math.max(0, Math.min(scaleMax, pct));
  const status = pct < goodFrom ? "darunter" : pct > goodTo ? "darüber" : "im Ziel";
  const corridorLeft = (Math.min(goodFrom, scaleMax) / scaleMax) * 100;
  const corridorW =
    ((Math.min(goodTo, scaleMax) - Math.min(goodFrom, scaleMax)) / scaleMax) * 100;
  const targetTick = (Math.min(100, scaleMax) / scaleMax) * 100;

  const p = useSharedValue(reduce ? clampedPct : 0);
  useEffect(() => {
    p.value = reduce
      ? clampedPct
      : withTiming(clampedPct, { duration: 800, easing: Easing.out(Easing.cubic) });
  }, [clampedPct, reduce, p]);
  const markerStyle = useAnimatedStyle(() => ({ left: `${(p.value / scaleMax) * 100}%` }));

  return (
    <View>
      <View style={vizStyles.targetHead}>
        <Text style={[vizStyles.targetLabel, { color: c.ink }]}>{label}</Text>
        <Text style={[vizStyles.targetVal, { color: c.secondary }]}>
          {valueText} · {status}
        </Text>
      </View>
      <View style={vizStyles.targetWrap}>
        <View style={[vizStyles.targetTrack, { backgroundColor: c.surfaceSunken }]}>
          <View
            style={{
              position: "absolute",
              left: `${corridorLeft}%`,
              width: `${corridorW}%`,
              top: 0,
              bottom: 0,
              backgroundColor: withAlpha(c.ink, 0.12),
            }}
          />
          <View
            style={{
              position: "absolute",
              left: `${targetTick}%`,
              top: 0,
              bottom: 0,
              width: 1.5,
              backgroundColor: c.tertiary,
            }}
          />
        </View>
        <Animated.View style={[vizStyles.targetMarker, { backgroundColor: c.ink }, markerStyle]} />
      </View>
    </View>
  );
}

const vizStyles = StyleSheet.create({
  arcCaption: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  corridorLegend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
  },
  corridorSwatch: {
    width: 18,
    height: 12,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  corridorText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  bandTrack: {
    flexDirection: "row",
    borderRadius: 999,
    overflow: "hidden",
    position: "relative",
  },
  bandMarker: {
    position: "absolute",
    top: -3,
    width: 3,
    height: 14,
    borderRadius: 2,
    marginLeft: -1.5,
  },
  zoneHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 5,
    gap: 8,
  },
  zoneLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
    flexShrink: 1,
  },
  zoneVal: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  zoneTrack: {
    height: 10,
    borderRadius: 999,
    overflow: "hidden",
    position: "relative",
  },
  targetHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 7,
    gap: 8,
  },
  targetLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13.5,
  },
  targetVal: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  targetWrap: {
    position: "relative",
    justifyContent: "center",
  },
  targetTrack: {
    height: 12,
    borderRadius: 999,
    overflow: "hidden",
    position: "relative",
  },
  targetMarker: {
    position: "absolute",
    top: -3,
    width: 3,
    height: 18,
    borderRadius: 2,
    marginLeft: -1.5,
  },
});
