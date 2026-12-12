import { useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { absolute, money } from "@finance/domain";

import { Amount, useHideAmounts, useMoneyText } from "../../src/components/Amount";
import { EmptyState } from "../../src/components/EmptyState";
import { Screen } from "../../src/components/Screen";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { useNetWorth, type NetWorth, type NetWorthAccount } from "../../src/features/networth/queries";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

const RANGES = [
  { value: "6", label: "6M" },
  { value: "12", label: "1Y" },
  { value: "24", label: "2Y" },
  { value: "60", label: "5Y" },
] as const;
type Range = (typeof RANGES)[number]["value"];

/** "2026-12" or "2026-12-12" → "Dec" / "Dec 2026" / "12 Dec 2026". */
function dateLabel(date: string, style: "month" | "monthYear" | "day"): string {
  const [y, m, d = 1] = date.split("-").map(Number) as [number, number, number?];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    ...(style === "day" ? { day: "numeric" } : {}),
    month: "short",
    ...(style === "month" ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** Axis labels: ₹12.5L, ₹40k, ₹1.2Cr (Indian units for INR, k/M otherwise). */
function compact(value: number, currency: string): string {
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const abs = Math.abs(value);
  const units: [number, string][] =
    currency === "INR" ? [[1e7, "Cr"], [1e5, "L"], [1e3, "k"]] : [[1e9, "B"], [1e6, "M"], [1e3, "k"]];
  const [div, unit] = units.find(([d]) => abs >= d) ?? [1, ""];
  const n = abs / div;
  return `${value < 0 ? "−" : ""}${symbol}${n >= 10 || div === 1 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, "")}${unit}`;
}

export default function NetWorthScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [range, setRange] = useState<Range>("12");
  const query = useNetWorth(Number(range));
  // Keep the last answer on screen while a new range loads, so the page doesn't flash to a skeleton.
  const last = useRef<NetWorth | undefined>(undefined);
  if (query.data) last.current = query.data;
  const data = query.data ?? last.current;

  if (!data && query.isPending) {
    return (
      <Screen title="Net worth" scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen title="Net worth">
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your net worth"
          body={query.error instanceof Error ? query.error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void query.refetch()}
        />
      </Screen>
    );
  }

  const currency = data.baseCurrency;

  if (data.assetAccounts.length === 0 && data.liabilityAccounts.length === 0) {
    return (
      <Screen title="Net worth">
        <EmptyState
          icon="stats-chart-outline"
          title="No accounts yet"
          body="Net worth is everything you own less everything you owe. Add an account — with what's in it today — and it starts tracking from there."
          actionLabel="Add an account"
          onAction={() => router.push("/accounts/new")}
        />
      </Screen>
    );
  }

  const assets = Math.abs(Number(data.assets));
  const owed = Math.abs(Number(data.liabilities));

  return (
    <Screen
      title="Net worth"
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={theme.brandText} />
      }
    >
      <View style={{ gap: 4 }}>
        <Amount value={money(data.netWorth)} currency={currency} size="hero" tone="neutral" />
        <MonthChange data={data} />
      </View>

      {data.unconvertedAccounts.length > 0 ? <UnconvertedNotice data={data} /> : null}

      <View style={[theme.card, { paddingTop: 16, paddingHorizontal: 18, paddingBottom: 14, gap: 16 }]}>
        <SegmentedControl label="Range" options={RANGES} value={range} onChange={setRange} />
        <TrendChart history={data.history} currency={currency} />
      </View>

      <View style={[theme.card, { padding: 20, gap: 6 }]}>
        <Text accessibilityRole="header" style={[typeScale.title, { color: theme.text, paddingBottom: 6 }]}>
          Owned vs owed
        </Text>
        {assets + owed > 0 ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", gap: 3 }}
          >
            {assets > 0 ? <View style={{ flex: assets, backgroundColor: theme.income }} /> : null}
            {owed > 0 ? <View style={{ flex: owed, backgroundColor: theme.expense }} /> : null}
          </View>
        ) : null}
        <SideRow
          label="Assets"
          color={theme.income}
          value={money(data.assets)}
          currency={currency}
          accounts={data.assetAccounts}
          empty="No asset accounts yet"
        />
        <View style={{ height: 1, backgroundColor: theme.border }} />
        <SideRow
          label="Liabilities"
          color={theme.expense}
          value={absolute(money(data.liabilities))}
          currency={currency}
          accounts={data.liabilityAccounts}
          empty="No debts recorded"
        />
      </View>

      <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
        As of {dateLabel(data.asOf, "day")} · {currency} · includes archived accounts
      </Text>
    </Screen>
  );
}

/**
 * The headline movement since last month. Direction is carried by an arrow and
 * the word in the label, not colour alone. The percentage is omitted when the
 * server sends null — a percentage of a zero or negative base would mislead.
 */
function MonthChange({ data }: { data: NetWorth }) {
  const theme = useTheme();
  const moneyText = useMoneyText();
  const hide = useHideAmounts();
  const change = Number(data.monthChange);
  const [y, m] = data.asOf.split("-").map(Number) as [number, number];
  const prev = dateLabel(new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7), "month");

  if (change === 0) {
    return <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Unchanged since {prev}</Text>;
  }

  const up = change > 0;
  const fg = up ? theme.income : theme.expense;
  const pct = data.monthChangePercent;

  return (
    <View
      accessible
      accessibilityLabel={`${up ? "Up" : "Down"} ${hide ? "amount hidden" : moneyText(absolute(money(data.monthChange)), data.baseCurrency)}${
        pct != null && !hide ? `, ${Math.abs(pct).toFixed(1)} percent` : ""
      } since ${prev}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
    >
      <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: up ? theme.incomeSoft : theme.expenseSoft }}>
        <Text style={{ color: fg, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
          {up ? "▲" : "▼"} {moneyText(absolute(money(data.monthChange)), data.baseCurrency)}
          {pct != null ? ` · ${hide ? "••" : `${Math.abs(pct).toFixed(1)}%`}` : ""}
        </Text>
      </View>
      <Text style={[typeScale.footnote, { color: theme.textMuted }]}>since {prev}</Text>
    </View>
  );
}

/**
 * Net worth as an area line on a real zero baseline: a series drifting between
 * ₹9.8L and ₹10L looks flat because it is, and a negative month dips below zero.
 */
function TrendChart({ history, currency }: { history: NetWorth["history"]; currency: string }) {
  const theme = useTheme();
  const hide = useHideAmounts();
  const moneyText = useMoneyText();
  const [width, setWidth] = useState(0);
  const fontFamily = Platform.OS === "web" ? "system-ui, -apple-system, sans-serif" : undefined;

  const values = history.map((p) => Number(p.netWorth));
  if (values.length === 0 || values.every((v) => v === 0)) {
    return (
      <Text style={[typeScale.footnote, { color: theme.textMuted, textAlign: "center", paddingVertical: 20 }]}>
        Nothing to plot yet. Add an account balance or a transaction and your position appears here.
      </Text>
    );
  }

  const h = 120;
  const top = 14; // room for the top gridline's label
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const n = values.length;
  const X = (i: number) => (n === 1 ? width : (i / (n - 1)) * width);
  const Y = (v: number) => top + (1 - (v - lo) / span) * (h - top);
  const line = values.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  const grid = [lo, (lo + hi) / 2, hi];
  const ticks = n <= 5 ? history.map((_, i) => i) : [0, 1, 2, 3, 4].map((k) => Math.round((k * (n - 1)) / 4));
  const color = theme.category[0]!;
  const lastIdx = n - 1;

  const peak = history[values.indexOf(Math.max(...values))]!;
  const summary = `Net worth from ${dateLabel(history[0]!.month, "monthYear")} to ${dateLabel(history[lastIdx]!.month, "monthYear")}: ${moneyText(
    money(history[0]!.netWorth),
    currency,
  )} to ${moneyText(money(history[lastIdx]!.netWorth), currency)}, peak ${moneyText(money(peak.netWorth), currency)} in ${dateLabel(peak.month, "monthYear")}.`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: h + 20 }}
    >
      {width > 0 ? (
        <Svg width={width} height={h + 20} style={{ overflow: "visible" }}>
          {grid.map((v, i) => (
            <Line key={`g${i}`} x1={0} x2={width} y1={Y(v)} y2={Y(v)} stroke={theme.border} strokeWidth={1} />
          ))}
          {grid.map((v, i) => (
            <SvgText key={`l${i}`} fontFamily={fontFamily} x={0} y={Y(v) - 4} fontSize={11} fill={theme.textMuted}>
              {hide ? "••" : compact(v, currency)}
            </SvgText>
          ))}
          {/* Zero baseline, drawn stronger than the gridlines. */}
          <Line x1={0} x2={width} y1={Y(0)} y2={Y(0)} stroke={theme.textMuted} strokeOpacity={0.5} />
          {n > 1 ? (
            <>
              <Path d={`${line} L${X(lastIdx)} ${Y(0)} L0 ${Y(0)}Z`} fill={color} fillOpacity={0.15} />
              <Path d={line} fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : null}
          <Circle cx={X(lastIdx)} cy={Y(values[lastIdx]!)} r={5} fill={color} />
          {ticks.map((idx, i) => (
            <SvgText
              key={`x${idx}`}
              fontFamily={fontFamily}
              x={X(idx)}
              y={h + 16}
              fontSize={11}
              fill={theme.textMuted}
              textAnchor={i === 0 && n > 1 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
            >
              {dateLabel(history[idx]!.month, "month")}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

/** "Assets" / "Liabilities": a colour key, each account's share, the total, and a way to the accounts. */
function SideRow({
  label,
  color,
  value,
  currency,
  accounts,
  empty,
}: {
  label: string;
  color: string;
  value: ReturnType<typeof money>;
  currency: string;
  accounts: NetWorthAccount[];
  empty: string;
}) {
  const theme = useTheme();
  const router = useRouter();
  const shares = accounts
    .filter((a) => a.convertible)
    .sort((a, b) => b.share - a.share)
    .map((a) => `${a.name} ${a.share.toFixed(0)}%`)
    .join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens your accounts"
      onPress={() => router.push("/accounts")}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <View style={{ flex: 1 }}>
        <Text style={[typeScale.sub, { color: theme.text }]}>{label}</Text>
        <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>
          {shares || empty}
        </Text>
      </View>
      <Amount value={value} currency={currency} size="sm" tone="neutral" />
      <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
    </Pressable>
  );
}

/**
 * Missing exchange rates understate every converted total, so this says so
 * plainly rather than letting the user read a wrong number as a right one.
 */
function UnconvertedNotice({ data }: { data: NetWorth }) {
  const theme = useTheme();
  const names = data.unconvertedAccounts.map((a) => `${a.name} (${a.currency})`).join(", ");

  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 14, borderRadius: 14, backgroundColor: theme.warningSoft }}>
      <Ionicons name="alert-circle-outline" size={19} color={theme.warning} />
      <Text style={[typeScale.footnote, { color: theme.text, flex: 1 }]}>
        Not included in these figures: {names}. Add an exchange rate to {data.baseCurrency} to count it — a guessed rate
        would be worse than an honest gap.
      </Text>
    </View>
  );
}
