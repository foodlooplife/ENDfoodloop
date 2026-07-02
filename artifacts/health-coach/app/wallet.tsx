import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, Card, SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { WalletEntry, WalletEntryType } from "@/lib/types";

function euro(cents: number) {
  return `${(cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function signedEuro(e: WalletEntry) {
  const sign = e.type === "credit" || e.type === "reversal" ? "+" : "−";
  return `${sign}${euro(e.amountCents)}`;
}

export default function WalletScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { walletEntries, rewardsPoints } = useFoodLoop();

  const meta: Record<WalletEntryType, { color: string; icon: React.ComponentProps<typeof Feather>["name"]; label: string }> = {
    credit: { color: c.green, icon: "arrow-down-left", label: "Gutschrift" },
    debit: { color: c.ink, icon: "arrow-up-right", label: "Ausgabe" },
    hold: { color: c.orange, icon: "clock", label: "Reserviert" },
    reversal: { color: c.blue, icon: "rotate-ccw", label: "Storno" },
  };

  const { available, held, credited, spent } = useMemo(() => {
    let avail = 0;
    let held = 0;
    let credited = 0;
    let spent = 0;
    for (const e of walletEntries) {
      if (e.type === "credit" || e.type === "reversal") {
        avail += e.amountCents;
        credited += e.amountCents;
      } else if (e.type === "debit") {
        avail -= e.amountCents;
        spent += e.amountCents;
      } else if (e.type === "hold") {
        held += e.amountCents;
      }
    }
    return { available: avail - held, held, credited, spent };
  }, [walletEntries]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Wallet
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Arbeitgeber-Budget, Challenge-Belohnungen und Partner-Guthaben — transparent an einem Ort.
        </Text>

        <View style={{ marginTop: 14 }}>
          <ScoreConnectionBadge subScore="consistency" text="Guthaben entsteht aus deiner Consistency & den Rewards" />
        </View>

        {/* Balance hero */}
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
            Verfügbares Guthaben
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 40, color: "#fff", letterSpacing: -1, marginTop: 4, fontVariant: ["tabular-nums"] }}>
            {euro(available)}
          </Text>
          {held > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
              <Feather name="clock" size={13} color={withAlpha("#FFFFFF", 0.7)} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
                {euro(held)} reserviert für offene Buchungen
              </Text>
            </View>
          ) : null}
        </Card>

        {/* Mini stats */}
        <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
          <Card style={{ flex: 1, paddingVertical: 16 }}>
            <Feather name="arrow-down-left" size={18} color={c.green} />
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, marginTop: 8, fontVariant: ["tabular-nums"] }}>
              {euro(credited)}
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, marginTop: 2 }}>
              Gutgeschrieben
            </Text>
          </Card>
          <Card style={{ flex: 1, paddingVertical: 16 }}>
            <Feather name="arrow-up-right" size={18} color={c.ink} />
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, marginTop: 8, fontVariant: ["tabular-nums"] }}>
              {euro(spent)}
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, marginTop: 2 }}>
              Ausgegeben
            </Text>
          </Card>
        </View>

        {/* Rewards bridge */}
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/rewards");
          }}
          style={{ marginTop: 12 }}
        >
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={[styles.icon, { width: 42, height: 42, borderRadius: 13, backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name="gift" size={20} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                FoodLoop Rewards
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2 }}>
                {rewardsPoints.toLocaleString("de-DE")} Punkte · gegen Guthaben einlösen
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={c.tertiary} />
          </Card>
        </Pressable>

        <View style={{ height: 26 }} />
        <SectionHeader title="Verlauf" />
        <Card style={{ paddingVertical: 6 }}>
          {walletEntries
            .slice()
            .reverse()
            .map((e, i) => {
              const m = meta[e.type];
              return (
                <View
                  key={e.id}
                  style={[
                    styles.row,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: withAlpha(m.color, 0.12) }]}>
                    <Feather name={m.icon} size={16} color={m.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                      {e.description}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                      {e.source} · {new Date(e.date).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Text
                      style={{
                        fontFamily: "Inter_700Bold",
                        fontSize: 15,
                        color: e.type === "credit" || e.type === "reversal" ? c.green : e.type === "hold" ? c.orange : c.ink,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {signedEuro(e)}
                    </Text>
                    {e.type === "hold" ? <Badge label={m.label} color={c.orange} /> : null}
                  </View>
                </View>
              );
            })}
        </Card>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 16, lineHeight: 16 }}>
          Demo-Wallet. In der Vollversion laufen Auszahlungen über einen geprüften Zahlungsdienstleister.
        </Text>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 12 },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
