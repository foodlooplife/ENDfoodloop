import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  getListHealthMetricsQueryKey,
  useListHealthMetrics,
  type HealthMetric,
  type HealthProvider,
} from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";
import { metricLabel } from "@/lib/wearableProviders";

const PROVIDER_NAMES: Record<string, string> = {
  apple_health: "Apple Health",
  google_health_connect: "Google Health Connect",
  oura: "Oura Ring",
  whoop: "WHOOP",
  garmin: "Garmin",
  fitbit: "Fitbit",
  strava: "Strava",
  manual: "Manuelle Eingabe",
};

function isHealthProvider(v: string | undefined): v is HealthProvider {
  return v != null && v in PROVIDER_NAMES;
}

function formatValue(m: HealthMetric): string {
  if (m.value == null) return "—";
  const rounded = Math.round(m.value * 100) / 100;
  return m.unit ? `${rounded.toLocaleString("de-DE")} ${m.unit}` : rounded.toLocaleString("de-DE");
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type Group = {
  metricType: string;
  samples: HealthMetric[];
};

export default function ImportedDataDetailScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ provider: string }>();
  const provider = isHealthProvider(params.provider) ? params.provider : undefined;
  const providerName = provider ? PROVIDER_NAMES[provider] : "Unbekannte Quelle";

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const metrics = useListHealthMetrics(
    { provider, limit: 500 },
    {
      query: {
        enabled: !!provider,
        queryKey: getListHealthMetricsQueryKey({ provider, limit: 500 }),
        retry: false,
      },
    },
  );

  // Group samples by canonical metric type, newest first within each group.
  const groups: Group[] = React.useMemo(() => {
    const byType = new Map<string, HealthMetric[]>();
    for (const m of metrics.data ?? []) {
      const arr = byType.get(m.metricType) ?? [];
      arr.push(m);
      byType.set(m.metricType, arr);
    }
    const result: Group[] = [];
    for (const [metricType, samples] of byType) {
      samples.sort(
        (a, b) => new Date(b.startTime ?? 0).getTime() - new Date(a.startTime ?? 0).getTime(),
      );
      result.push({ metricType, samples });
    }
    result.sort((a, b) => b.samples.length - a.samples.length);
    return result;
  }, [metrics.data]);

  const total = metrics.data?.length ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 14 }}
        >
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>
            Apps & Geräte
          </Text>
        </Pressable>

        <Text
          style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}
        >
          Importierte Daten
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 14,
            color: c.secondary,
            marginTop: 6,
            lineHeight: 20,
          }}
        >
          {`Alle von ${providerName} importierten Messwerte – genau die Werte, aus denen FoodLoop deinen Biological Score berechnet.`}
        </Text>

        {!provider ? (
          <Banner text="Diese Datenquelle ist unbekannt." />
        ) : metrics.isLoading ? (
          <View style={{ paddingVertical: 32, alignItems: "center" }}>
            <ActivityIndicator color={c.ink} />
          </View>
        ) : metrics.isError ? (
          <Banner text="Die Messwerte konnten nicht geladen werden. Bitte versuche es später erneut." />
        ) : total === 0 ? (
          <Banner text="Für diese Quelle wurden noch keine Messwerte importiert." />
        ) : (
          <>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginTop: 18,
                marginBottom: 6,
              }}
            >
              <Feather name="database" size={14} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                {`${total.toLocaleString("de-DE")} Messwerte · ${groups.length} Datentypen`}
              </Text>
            </View>

            <View style={{ gap: 14, marginTop: 10 }}>
              {groups.map((g) => (
                <MetricGroupCard key={g.metricType} group={g} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function MetricGroupCard({ group }: { group: Group }) {
  const c = useColors();
  const [expanded, setExpanded] = React.useState(false);
  const preview = expanded ? group.samples : group.samples.slice(0, 5);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
          {metricLabel(group.metricType)}
        </Text>
        <View
          style={[styles.countPill, { backgroundColor: c.backgroundAlt, borderColor: c.border }]}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.secondary }}>
            {`${group.samples.length.toLocaleString("de-DE")} Werte`}
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 12, gap: 2 }}>
        {preview.map((m, i) => (
          <View
            key={m.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingVertical: 9,
              borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: c.border,
            }}
          >
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary }}>
              {formatTime(m.startTime)}
            </Text>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
              {formatValue(m)}
            </Text>
          </View>
        ))}
      </View>

      {group.samples.length > 5 ? (
        <Pressable
          onPress={() => setExpanded((v) => !v)}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            marginTop: 10,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
            {expanded
              ? "Weniger anzeigen"
              : `Alle ${group.samples.length.toLocaleString("de-DE")} anzeigen`}
          </Text>
          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={13} color={c.tertiary} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Banner({ text }: { text: string }) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        marginTop: 20,
        padding: 14,
        borderRadius: c.radius,
        backgroundColor: c.backgroundAlt,
        borderColor: c.border,
        borderWidth: StyleSheet.hairlineWidth,
      }}
    >
      <Feather name="info" size={16} color={c.secondary} style={{ marginTop: 1 }} />
      <Text
        style={{
          flex: 1,
          fontFamily: "Inter_400Regular",
          fontSize: 13,
          color: c.secondary,
          lineHeight: 19,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
