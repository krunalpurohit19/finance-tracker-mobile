import { useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, FlatList, Platform, RefreshControl, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addDays, money, negate, today } from "@finance/domain";

import { Amount, useMoneyText } from "../../src/components/Amount";
import { GroupLabel, ListCard } from "../../src/components/Card";
import { ChipGroup } from "../../src/components/Chip";
import { EmptyState } from "../../src/components/EmptyState";
import { Screen } from "../../src/components/Screen";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { TAB_BAR_SPACE } from "../../src/components/TabBar";
import { TransactionRow, formatDay } from "../../src/components/TransactionRow";
import { useDashboard, useSpendPace } from "../../src/features/dashboard/queries";
import { useSettings } from "../../src/features/settings/queries";
import { useTransactions, type Transaction } from "../../src/features/transactions/queries";
import { gutter, type as typeScale, useTheme } from "../../src/theme/tokens";

/** Group by day, so the list reads as a diary rather than a flat table. */
function groupByDate(items: Transaction[]) {
  const groups: { date: string; items: Transaction[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.date === item.occurredOn) last.items.push(item);
    else groups.push({ date: item.occurredOn, items: [item] });
  }
  return groups;
}

const FILTERS = [
  { value: "ALL", label: "All" },
  { value: "EXPENSE", label: "Spending" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfers" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

export default function TransactionsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const moneyText = useMoneyText();
  const todayDate = today(useSettings().data?.preferences.timezone || "Asia/Kolkata");
  const { data, isPending, isError, error, refetch, isRefetching, fetchNextPage, hasNextPage } = useTransactions();
  const thisMonth = useDashboard("this-month");
  const lastMonth = useDashboard("last-month");
  const pace = useSpendPace(todayDate);

  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");

  const items = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data]);
  // Filters what has been loaded; scrolling on keeps loading more to filter.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupByDate(
      items.filter(
        (tx) =>
          (filter === "ALL" || tx.type === filter) &&
          (!q || `${tx.merchant ?? ""} ${tx.categoryName ?? ""} ${tx.accountName}`.toLowerCase().includes(q)),
      ),
    );
  }, [items, filter, query]);

  if (isPending) {
    return (
      <Screen scroll={false}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenSkeleton />
        </View>
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title="Activity" tab>
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your activity"
          body={error instanceof Error ? error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void refetch()}
        />
      </Screen>
    );
  }

  if (items.length === 0) {
    return (
      <Screen title="Activity" tab>
        <EmptyState
          icon="receipt-outline"
          title="No activity yet"
          body="Every expense, income and transfer you record shows up here, newest first."
          actionLabel="Add a transaction"
          onAction={() => router.push("/transaction/new")}
        />
      </Screen>
    );
  }

  const monthOf = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const monthName = monthOf(todayDate);
  const prevName = lastMonth.data ? monthOf(lastMonth.data.period.from) : "";
  // Same point last month, not all of it: early in a month a full-month comparison always looks like a drop.
  const day = Number(todayDate.slice(8));
  const lastSoFar = pace.data?.lastMonth[Math.min(day, pace.data.lastMonth.length) - 1];
  const delta = thisMonth.data && lastSoFar != null ? Number(thisMonth.data.expenses) - lastSoFar : null;
  const dayLabel = (d: string) => (d === todayDate ? "Today" : d === addDays(todayDate, -1) ? "Yesterday" : formatDay(d));
  const dayTotal = (txs: Transaction[]) =>
    txs.reduce((s, t) => s + (t.type === "EXPENSE" ? -Number(t.baseAmount) : t.type === "INCOME" ? Number(t.baseAmount) : 0), 0);

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: insets.top + 12, paddingBottom: TAB_BAR_SPACE + insets.bottom, gap: 12 }}
      data={groups}
      keyExtractor={(group) => group.date}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => {
            void refetch();
            void thisMonth.refetch();
            void lastMonth.refetch();
            void pace.refetch();
          }}
          tintColor={theme.brandText}
        />
      }
      onEndReached={() => {
        if (hasNextPage) void fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[typeScale.largeTitle, { color: theme.text }]}>
            Activity
          </Text>
          <View style={{ height: 54, borderRadius: 14, backgroundColor: theme.fill, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 10 }}>
            <Ionicons name="search" size={20} color={theme.textMuted} />
            <TextInput
              accessibilityLabel="Search transactions"
              value={query}
              onChangeText={setQuery}
              placeholder="Search merchant or category"
              placeholderTextColor={theme.textMuted}
              returnKeyType="search"
              style={[{ flex: 1, color: theme.text, fontSize: 17 }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]}
            />
          </View>
          <ChipGroup label="Show" options={FILTERS} value={filter} onChange={setFilter} />
          {thisMonth.data ? (
            <View style={[theme.card, { paddingVertical: 14, paddingHorizontal: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }]}>
              <View style={{ flexShrink: 1 }}>
                <Text style={[typeScale.footnote, { color: theme.textMuted }]}>{monthName} so far</Text>
                <Amount value={negate(money(thisMonth.data.expenses))} currency={thisMonth.data.baseCurrency} size="lg" tone="neutral" />
              </View>
              {delta != null ? (
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[typeScale.footnote, { color: theme.textMuted }]}>vs {day} {prevName.slice(0, 3)}</Text>
                  <Text style={[typeScale.sub, { fontWeight: "600", color: delta > 0 ? theme.expense : theme.income, fontVariant: ["tabular-nums"] }]}>
                    {delta > 0 ? "▲" : "▼"} {moneyText(money(Math.abs(delta).toFixed(2)), thisMonth.data.baseCurrency)}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        <Text style={{ color: theme.textMuted, fontSize: 14, textAlign: "center", paddingVertical: 24 }}>
          {query ? "No matches. Try another merchant, or clear the search." : "Nothing of this kind in what's loaded so far."}
        </Text>
      }
      renderItem={({ item: group }) => {
        const total = dayTotal(group.items);
        return (
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingRight: 4 }}>
              <GroupLabel>{dayLabel(group.date)}</GroupLabel>
              <Text style={[typeScale.footnote, { color: theme.textMuted, fontVariant: ["tabular-nums"] }]}>
                {total === 0 ? "" : `${total > 0 ? "+" : ""}${moneyText(money(total.toFixed(2)), group.items[0]!.baseCurrency)}`}
              </Text>
            </View>
            <ListCard>
              {group.items.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} />
              ))}
            </ListCard>
          </View>
        );
      }}
      ListFooterComponent={
        hasNextPage ? (
          <View style={{ paddingVertical: 16 }}>
            <ActivityIndicator color={theme.brandText} />
          </View>
        ) : undefined
      }
    />
  );
}
