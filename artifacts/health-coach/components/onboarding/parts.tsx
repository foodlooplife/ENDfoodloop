import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";

/** Section heading inside a step. */
export function GroupLabel({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <Text
      style={{
        fontFamily: "Inter_600SemiBold",
        fontSize: 13,
        color: c.secondary,
        marginBottom: 10,
        letterSpacing: 0.2,
      }}
    >
      {children}
    </Text>
  );
}

/** Standard step header: big title + subtitle, with an optional Skip action. */
export function StepShell({
  title,
  subtitle,
  sensitive,
  onSkip,
  children,
}: {
  title: string;
  subtitle?: string;
  sensitive?: boolean;
  onSkip?: () => void;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View>
      <Text
        style={{
          fontFamily: "Inter_700Bold",
          fontSize: 27,
          color: c.ink,
          letterSpacing: -0.7,
          marginBottom: 6,
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 14,
            color: c.tertiary,
            marginBottom: 18,
            lineHeight: 20,
          }}
        >
          {subtitle}
        </Text>
      ) : (
        <View style={{ height: 6 }} />
      )}
      {sensitive ? (
        <View
          style={[
            styles.sensitiveRow,
            { borderColor: c.border, backgroundColor: c.backgroundAlt },
          ]}
        >
          <Feather name="lock" size={13} color={c.tertiary} />
          <Text
            style={{
              flex: 1,
              fontFamily: "Inter_500Medium",
              fontSize: 12,
              color: c.tertiary,
              lineHeight: 16,
            }}
          >
            Sensible Daten — freiwillig. Du kannst diesen Schritt überspringen.
          </Text>
          {onSkip ? (
            <Pressable onPress={onSkip} hitSlop={8}>
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 13,
                  color: c.ink,
                }}
              >
                Überspringen
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Large selectable tile with icon + label + detail (single-select look). */
export function ChoiceTile({
  icon,
  label,
  detail,
  active,
  onPress,
}: {
  icon?: string;
  label: string;
  detail?: string;
  active: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        styles.tile,
        {
          backgroundColor: c.surface,
          borderColor: active ? c.ink : c.border,
          borderWidth: active ? 1.5 : StyleSheet.hairlineWidth,
          borderRadius: c.radius,
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.tileIcon,
            { backgroundColor: active ? c.ink : c.backgroundAlt },
          ]}
        >
          <Feather
            name={icon as any}
            size={18}
            color={active ? "#fff" : c.secondary}
          />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 15,
            color: c.ink,
          }}
        >
          {label}
        </Text>
        {detail ? (
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12,
              color: c.tertiary,
              marginTop: 1,
            }}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <Feather
        name={active ? "check-circle" : "circle"}
        size={20}
        color={active ? c.ink : c.tertiary}
      />
    </Pressable>
  );
}

/** Compact pill chip used for single- and multi-select. */
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        styles.chip,
        {
          backgroundColor: active ? c.ink : c.surface,
          borderColor: active ? c.ink : c.border,
        },
      ]}
    >
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 14,
          color: active ? "#fff" : c.secondary,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipWrap({ children }: { children: React.ReactNode }) {
  return <View style={styles.chipWrap}>{children}</View>;
}

/** +/- numeric stepper with a unit suffix. */
export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  decimals = 0,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  decimals?: number;
}) {
  const c = useColors();
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const round = (v: number) =>
    Math.round(v * 10 ** decimals) / 10 ** decimals;
  return (
    <View
      style={[
        styles.stepper,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: "Inter_500Medium",
            fontSize: 14,
            color: c.secondary,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 20,
            color: c.ink,
            marginTop: 2,
            letterSpacing: -0.4,
          }}
        >
          {value.toFixed(decimals)}
          {unit ? (
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>
              {" "}
              {unit}
            </Text>
          ) : null}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <StepBtn
          icon="minus"
          disabled={value <= min}
          onPress={() => onChange(clamp(round(value - step)))}
        />
        <StepBtn
          icon="plus"
          disabled={value >= max}
          onPress={() => onChange(clamp(round(value + step)))}
        />
      </View>
    </View>
  );
}

function StepBtn({
  icon,
  onPress,
  disabled,
}: {
  icon: "plus" | "minus";
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        tapFeedback();
        onPress();
      }}
      style={[
        styles.stepBtn,
        {
          backgroundColor: disabled ? c.surfaceSunken : c.ink,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Feather name={icon} size={18} color="#fff" />
    </Pressable>
  );
}

/** Labelled text input (optional numeric). */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  suffix,
  autoFocus,
}: {
  label?: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "numeric" | "decimal-pad" | "number-pad";
  suffix?: string;
  autoFocus?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <GroupLabel>{label}</GroupLabel> : null}
      <View
        style={[
          styles.field,
          { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={c.tertiary}
          keyboardType={keyboardType}
          autoFocus={autoFocus}
          style={{
            flex: 1,
            fontFamily: "Inter_500Medium",
            fontSize: 16,
            color: c.ink,
            paddingVertical: 0,
          }}
        />
        {suffix ? (
          <Text
            style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}
          >
            {suffix}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Inline segmented control (single select among 2-4 options). */
export function SegmentRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useColors();
  return (
    <View
      style={[
        styles.segment,
        { backgroundColor: c.surfaceSunken, borderRadius: c.radius },
      ]}
    >
      {options.map((o) => {
        const active = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              tapFeedback();
              onChange(o.id);
            }}
            style={[
              styles.segmentItem,
              active && {
                backgroundColor: c.surface,
                borderRadius: c.radius - 4,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: active ? "Inter_600SemiBold" : "Inter_500Medium",
                fontSize: 13,
                color: active ? c.ink : c.tertiary,
              }}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Row with a label/detail and a right-aligned switch-like toggle. */
export function ToggleRow({
  label,
  detail,
  value,
  onToggle,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onToggle: (v: boolean) => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onToggle(!value);
      }}
      style={[
        styles.toggleRow,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
      ]}
    >
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text
          style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}
        >
          {label}
        </Text>
        {detail ? (
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12,
              color: c.tertiary,
              marginTop: 2,
              lineHeight: 16,
            }}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.toggleTrack,
          { backgroundColor: value ? c.ink : c.surfaceSunken },
        ]}
      >
        <View
          style={[
            styles.toggleThumb,
            { alignSelf: value ? "flex-end" : "flex-start" },
          ]}
        />
      </View>
    </Pressable>
  );
}

/** A 1-5 rating selector rendered as five tappable dots. */
export function ScaleRow({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  lowLabel?: string;
  highLabel?: string;
}) {
  const c = useColors();
  return (
    <View style={{ marginBottom: 16 }}>
      <GroupLabel>{label}</GroupLabel>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= value;
          return (
            <Pressable
              key={n}
              onPress={() => {
                tapFeedback();
                onChange(n);
              }}
              style={[
                styles.scaleDot,
                {
                  backgroundColor: active ? c.ink : c.surface,
                  borderColor: active ? c.ink : c.border,
                },
              ]}
            >
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 15,
                  color: active ? "#fff" : c.tertiary,
                }}
              >
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {lowLabel || highLabel ? (
        <View style={styles.scaleLabels}>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
            {lowLabel}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
            {highLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Reorderable priority list (up/down controls — no gesture deps). */
export function PriorityList({
  items,
  onMove,
}: {
  items: { id: string; label: string; detail?: string }[];
  onMove: (id: string, dir: -1 | 1) => void;
}) {
  const c = useColors();
  return (
    <View style={{ gap: 10 }}>
      {items.map((it, i) => (
        <View
          key={it.id}
          style={[
            styles.priorityRow,
            { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
          ]}
        >
          <View
            style={[styles.rankBadge, { backgroundColor: c.ink }]}
          >
            <Text
              style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" }}
            >
              {i + 1}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}
            >
              {it.label}
            </Text>
            {it.detail ? (
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 12,
                  color: c.tertiary,
                  marginTop: 1,
                }}
              >
                {it.detail}
              </Text>
            ) : null}
          </View>
          <View style={{ gap: 4 }}>
            <MoveBtn
              icon="chevron-up"
              disabled={i === 0}
              onPress={() => onMove(it.id, -1)}
            />
            <MoveBtn
              icon="chevron-down"
              disabled={i === items.length - 1}
              onPress={() => onMove(it.id, 1)}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function MoveBtn({
  icon,
  onPress,
  disabled,
}: {
  icon: "chevron-up" | "chevron-down";
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        tapFeedback();
        onPress();
      }}
      hitSlop={4}
      style={[
        styles.moveBtn,
        { backgroundColor: c.backgroundAlt, opacity: disabled ? 0.35 : 1 },
      ]}
    >
      <Feather name={icon} size={16} color={c.ink} />
    </Pressable>
  );
}

/** Medical / sensitivity disclaimer callout. */
export function Disclaimer({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.disclaimer,
        { borderColor: c.border, backgroundColor: withAlpha(c.ink, 0.03) },
      ]}
    >
      <Feather name="info" size={14} color={c.tertiary} />
      <Text
        style={{
          flex: 1,
          fontFamily: "Inter_400Regular",
          fontSize: 12,
          color: c.secondary,
          lineHeight: 17,
        }}
      >
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sensitiveRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 16,
  },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  stepBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  toggleTrack: {
    width: 48,
    height: 30,
    borderRadius: 999,
    padding: 3,
    justifyContent: "center",
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: "#fff",
  },
  scaleDot: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  scaleLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  priorityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  moveBtn: {
    width: 30,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  disclaimer: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
  },
});
