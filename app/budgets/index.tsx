import { useState } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { money, today } from "@finance/domain";

import { Amount, useMoneyText } from "../../src/components/Amount";
import { Card, ListCard } from "../../src/components/Card";
import { EmptyState } from "../../src/components/EmptyState";
import { IconTile } from "../../src/components/IconTile";
import { ProgressBar } from "../../src/components/ProgressBar";
import { Screen } from "../../src/components/Screen";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { StatusPill, toneColors, type PillTone } from "../../src/components/StatusPill";
import { categoryStyle } from "../../src/components/categoryStyle";
import { useBudgets } from "../../src/features/budgets/queries";
import { useSettings } from "../../src/features/settings/queries";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

const m2 = (v: number) => money(v.toFixed(2));

export default function BudgetsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const moneyText = useMoneyText();
  const [open, setOpen] = useState<string | null>(null);
  const { data, isPending, isError, error, refetch, isRefetching } = useBudgets();
  // Budgets are kept in the base currency.
  const { data: settings } = useSettings();
  const action = { label: "New budget", onPress: () => router.push("/budgets/new") };

  if (isPending) {
    return (
      <Screen title="Budgets" action={action} scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title="Budgets" action={action}>
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your budgets"
          body={error instanceof Error ? error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void refetch()}
        />
      </Screen>
    );
  }

  if (data.length === 0) {
    return (
      <Screen title="Budgets" action={action}>
        <EmptyState
          icon="pie-chart-outline"
          title="No budgets yet"
          body="Set a monthly limit for a category, or one overall limit for everything. Spending counts toward it automatically — transfers between your own accounts never do."
          actionLabel="Set a budget"
          onAction={() => router.push("/budgets/new")}
        />
      </Screen>
    );
  }

  const currency = settings?.preferences.baseCurrency;
  const todayDate = today(settings?.preferences.timezone || "Asia/Kolkata");
  const [y, mo, d] = todayDate.split("-").map(Number) as [number, number, number];
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const daysLeft = daysInMonth - d + 1;
  const todayPct = (d / daysInMonth) * 100;
  const monthDate = new Date(Date.UTC(y, mo - 1, 1));
  const mon = monthDate.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  const monYear = monthDate.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

  // An overall budget already covers the category ones; adding both would double count.
  const overall = data.find((b) => b.categoryId == null);
  const counted = overall ? [overall] : data;
  const total = counted.reduce((s, b) => s + Number(b.amount), 0);
  const spent = counted.reduce((s, b) => s + Number(b.spent), 0);
  const left = total - spent;
  const pct = (b: (typeof data)[number]) => b.percentUsed ?? 0;
  const overCount = data.filter((b) => pct(b) > 100).length;
  const items = [...data].sort((a, b) => pct(b) - pct(a));
  const status = (p: number): [string, PillTone] =>
    p > 100 ? ["Over", "bad"] : p > todayPct + 15 || p >= 80 ? ["Ahead of pace", "warn"] : ["On track", "good"];

  return (
    <Screen
      title="Budgets"
      action={action}
      titleAccessory={
        <View
          accessibilityLabel={`Month: ${monYear}`}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.fill }}
        >
          <Ionicons name="calendar-outline" size={14} color={theme.text} />
          <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600" }}>{monYear}</Text>
        </View>
      }
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={theme.brandText} />}
    >
      <Card style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Left in budgets</Text>
            <Amount value={m2(left)} currency={currency} size="xl" tone={left < 0 ? "expense" : "neutral"} />
          </View>
          {overCount ? <StatusPill label={`${overCount} over`} tone="bad" icon="alert-circle" /> : null}
        </View>
        <Text style={[typeScale.footnote, { color: theme.textMuted, fontVariant: ["tabular-nums"], marginBottom: 14 }]}>
          {moneyText(m2(spent), currency)} of {moneyText(m2(total), currency)} · {moneyText(m2(Math.max(left, 0) / daysLeft), currency)}/day for{" "}
          {daysLeft} {daysLeft === 1 ? "day" : "days"}
        </Text>
        <ProgressBar percent={total ? (spent / total) * 100 : 0} color={spent > total ? theme.expense : theme.brand} height={12} marker={todayPct} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>1 {mon}</Text>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>▏Today ({Math.round(todayPct)}% of month)</Text>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
            {daysInMonth} {mon}
          </Text>
        </View>
      </Card>

      <ListCard>
        {items.map((b) => {
          const p = pct(b);
          const [label, tone] = status(p);
          const name = b.categoryId == null ? "Everything" : (b.categoryName ?? "Category");
          const style = b.categoryId == null ? { icon: "pie-chart" as const, color: theme.brandText, background: theme.brandSoft } : categoryStyle(name, theme);
          const remaining = Number(b.remaining);
          const isOpen = open === b.id;
          const leftText = remaining < 0 ? `${moneyText(m2(-remaining), currency)} over` : `${moneyText(m2(remaining), currency)} left`;
          return (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${name}, ${label}. ${moneyText(money(b.spent), currency)} of ${moneyText(money(b.amount), currency)}, ${leftText}.`}
              accessibilityHint={isOpen ? "Hides the pace details" : "Shows the pace details"}
              onPress={() => setOpen(isOpen ? null : b.id)}
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 14, minHeight: 80, paddingVertical: 14 }}
            >
              <IconTile {...style} size={40} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text numberOfLines={1} style={[typeScale.sub, { color: theme.text, flexShrink: 1 }]}>{name}</Text>
                  <StatusPill label={label} tone={tone} />
                </View>
                <View style={{ marginTop: 10, marginBottom: 6 }}>
                  <ProgressBar percent={p} color={tone === "good" ? theme.brand : toneColors(tone, theme).fg} height={8} marker={todayPct} />
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={[typeScale.footnote, { color: theme.textMuted, fontVariant: ["tabular-nums"] }]}>
                    <Text style={{ color: theme.text, fontWeight: "700" }}>{moneyText(money(b.spent), currency)}</Text> of{" "}
                    {moneyText(money(b.amount), currency)}
                  </Text>
                  <Text
                    style={[
                      typeScale.footnote,
                      { fontVariant: ["tabular-nums"], color: remaining < 0 ? theme.expense : theme.textMuted, fontWeight: remaining < 0 ? "700" : "500" },
                    ]}
                  >
                    {leftText}
                  </Text>
                </View>
                {isOpen ? (
                  <View style={{ marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: theme.fill }}>
                    <Text style={[typeScale.footnote, { color: theme.textMuted, fontVariant: ["tabular-nums"] }]}>
                      Expected by today:{" "}
                      <Text style={{ color: theme.text, fontWeight: "700" }}>{moneyText(m2((Number(b.amount) * d) / daysInMonth), currency)}</Text> · daily limit
                      for the rest of the month:{" "}
                      <Text style={{ color: theme.text, fontWeight: "700" }}>{moneyText(m2(Math.max(remaining, 0) / daysLeft), currency)}</Text>
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ListCard>

      <Text style={[typeScale.footnote, { color: theme.textMuted, textAlign: "center" }]}>
        ▏marks today. A bar past it is spending ahead of pace.
      </Text>
    </Screen>
  );
}
