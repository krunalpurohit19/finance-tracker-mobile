import { Fragment } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { money, multiply, negate, sum } from "@finance/domain";

import { Amount, useHideAmounts } from "../../src/components/Amount";
import { GroupLabel, ListCard } from "../../src/components/Card";
import { EmptyState } from "../../src/components/EmptyState";
import { IconTile } from "../../src/components/IconTile";
import { Screen } from "../../src/components/Screen";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { showToast } from "../../src/components/Toast";
import { categoryStyle } from "../../src/components/categoryStyle";
import { useDashboard } from "../../src/features/dashboard/queries";
import { useRecurring, useToggleRecurring, type RecurringRule } from "../../src/features/recurring/queries";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

/** "monthly", "every 2 weeks"… */
function cadence(rule: RecurringRule): string {
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[rule.frequency];
  const adverb = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" }[rule.frequency];
  return rule.interval === 1 ? adverb : `every ${rule.interval} ${unit}s`;
}

/** How many times a rule fires in an average month. */
function perMonth(rule: RecurringRule): number {
  const perYear = { DAILY: 365, WEEKLY: 52, MONTHLY: 12, YEARLY: 1 }[rule.frequency];
  return perYear / 12 / rule.interval;
}

/** "2026-12-15" → "Mon, 15 Dec" (short) or "Monday · 15 Dec" (long). */
function dayLabel(date: string, long = false): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d));
  const weekday = day.toLocaleDateString("en-IN", { weekday: long ? "long" : "short", timeZone: "UTC" });
  const rest = day.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return long ? `${weekday} · ${rest}` : `${weekday}, ${rest}`;
}

export default function RecurringScreen() {
  const theme = useTheme();
  const hide = useHideAmounts();
  const { data, isPending, isError, error, refetch, isRefetching } = useRecurring();
  const dashboard = useDashboard("this-month").data;
  const toggle = useToggleRecurring();

  if (isPending) {
    return (
      <Screen title="Recurring" scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title="Recurring">
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your recurring items"
          body={error instanceof Error ? error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void refetch()}
        />
      </Screen>
    );
  }

  if (data.length === 0) {
    return (
      <Screen title="Recurring">
        <EmptyState
          icon="repeat-outline"
          title="Nothing recurring yet"
          body="Salary, rent, subscriptions — set them up once and they record themselves. They're added when you open the app, and never added twice."
        />
      </Screen>
    );
  }

  const active = data.filter((r) => r.isActive);
  const paused = data.filter((r) => !r.isActive);

  // Monthly commitment: active expenses scaled to an average month. Only one
  // currency can be summed without a rate, so it's the base currency (or the
  // rules' own, when there's no dashboard yet and they all agree).
  const expenses = active.filter((r) => r.type === "EXPENSE");
  const currency = dashboard?.baseCurrency ?? expenses[0]?.currency ?? "INR";
  const counted = expenses.filter((r) => r.currency === currency);
  const committed = sum(counted.map((r) => multiply(money(r.amount), perMonth(r))));
  const otherCurrencies = [...new Set(expenses.filter((r) => r.currency !== currency).map((r) => r.currency))];
  const income = dashboard ? Number(dashboard.income) : 0;
  const share = income > 0 ? (Number(committed) / income) * 100 : null;

  // Active rules grouped by their next date, soonest first; paused ones last.
  const byDate = new Map<string, RecurringRule[]>();
  for (const rule of [...active].sort((a, b) => a.nextOccurrence.localeCompare(b.nextOccurrence))) {
    byDate.set(rule.nextOccurrence, [...(byDate.get(rule.nextOccurrence) ?? []), rule]);
  }
  const groups: [string, RecurringRule[]][] = [
    ...[...byDate.entries()].map(([date, rules]): [string, RecurringRule[]] => [`Due ${dayLabel(date, true)}`, rules]),
    ...(paused.length ? [[`Paused · ${paused.length}`, paused] as [string, RecurringRule[]]] : []),
  ];
  const next = active.length ? [...active].sort((a, b) => a.nextOccurrence.localeCompare(b.nextOccurrence))[0]! : null;

  function onToggle(rule: RecurringRule) {
    toggle.mutate(
      { id: rule.id, isActive: !rule.isActive },
      {
        onSuccess: () => showToast(`${rule.name} ${rule.isActive ? "paused" : "resumed"}`),
        onError: () => showToast(`Couldn't update ${rule.name}. Please try again.`),
      },
    );
  }

  const row = (rule: RecurringRule) => {
    const cat = categoryStyle(rule.categoryName, theme);
    const displayed = rule.type === "EXPENSE" ? negate(money(rule.amount)) : money(rule.amount);
    return (
      <View
        key={rule.id}
        style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingVertical: 10, opacity: rule.isActive ? 1 : 0.55 }}
      >
        <IconTile icon={cat.icon} color={cat.color} background={cat.background} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typeScale.sub, { color: theme.text }]}>
            {rule.name}
          </Text>
          <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>
            {rule.isActive ? `${rule.accountName} · ${cadence(rule)}` : "Paused"}
            {rule.endOn ? ` · ends ${rule.endOn}` : ""}
          </Text>
        </View>
        <Amount value={displayed} currency={rule.currency} size="sm" tone={rule.type === "INCOME" ? "income" : "neutral"} />
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: rule.isActive }}
          accessibilityLabel={`${rule.isActive ? "Pause" : "Resume"} ${rule.name}`}
          onPress={() => onToggle(rule)}
          hitSlop={2}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.fill,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name={rule.isActive ? "pause" : "play"} size={16} color={theme.text} />
        </Pressable>
      </View>
    );
  };

  return (
    <Screen
      title="Recurring"
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={theme.brandText} />
      }
    >
      <View style={[theme.card, { padding: 20, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Committed every month</Text>
          <Amount value={committed} currency={currency} size="xl" tone="neutral" />
          {share != null ? (
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
              {hide ? "••" : `${share.toFixed(1)}%`} of this month&apos;s income
            </Text>
          ) : null}
          {otherCurrencies.length ? (
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Excludes {otherCurrencies.join(", ")} items</Text>
          ) : null}
        </View>
        {next ? (
          <View style={{ backgroundColor: theme.surfaceElevated, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, alignItems: "flex-end" }}>
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Next</Text>
            <Text style={[typeScale.sub, { color: theme.text, fontWeight: "700" }]}>{dayLabel(next.nextOccurrence)}</Text>
          </View>
        ) : null}
      </View>

      {groups.map(([label, rules]) => (
        <Fragment key={label}>
          <GroupLabel>{label}</GroupLabel>
          <ListCard>{rules.map(row)}</ListCard>
        </Fragment>
      ))}

      <View style={{ flexDirection: "row", gap: 12, padding: 16, borderRadius: 22, backgroundColor: theme.surfaceElevated }}>
        <Ionicons name="information-circle-outline" size={20} color={theme.brandText} />
        <Text style={{ flex: 1, color: theme.textMuted, fontSize: 14, lineHeight: 20 }}>
          These are added automatically when you open the app, and never recorded twice.
        </Text>
      </View>
    </Screen>
  );
}
