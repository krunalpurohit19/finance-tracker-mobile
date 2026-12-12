import { useState } from "react";
import { Platform, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { money, today } from "@finance/domain";

import { Amount, useHideAmounts, useMoneyText } from "../../src/components/Amount";
import { Card, ListCard } from "../../src/components/Card";
import { EmptyState } from "../../src/components/EmptyState";
import { IconTile } from "../../src/components/IconTile";
import { ProgressBar } from "../../src/components/ProgressBar";
import { Screen } from "../../src/components/Screen";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { categoryStyle } from "../../src/components/categoryStyle";
import { PaceChart } from "../../src/components/charts/PaceChart";
import { useAnalytics, type Analytics } from "../../src/features/analytics/queries";
import { useBudgets } from "../../src/features/budgets/queries";
import { useSpendPace, type SpendPace } from "../../src/features/dashboard/queries";
import { useNetWorth, type NetWorth } from "../../src/features/networth/queries";
import { useSettings } from "../../src/features/settings/queries";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

/** SVG text on web falls back to a serif face; native SVG uses the system font. */
const svgFont = Platform.OS === "web" ? "system-ui, -apple-system, sans-serif" : undefined;

const VIEWS = [
  { value: "spending", label: "Spending" },
  { value: "cashflow", label: "Cash flow" },
  { value: "networth", label: "Net worth" },
] as const;
type ViewKey = (typeof VIEWS)[number]["value"];

/** "2026-12" → "Dec" (or "December" / "Dec 2026"). */
function monthLabel(ym: string, opts: Intl.DateTimeFormatOptions = { month: "short" }): string {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
}

/** ₹52k, ₹1.2L: chart labels and captions only. */
function compact(v: number): string {
  const sign = v < 0 ? "−" : "";
  const a = Math.abs(v);
  return `${sign}₹${a >= 100000 ? (a / 100000).toFixed(1).replace(/\.0$/, "") + "L" : Math.round(a / 1000) + "k"}`;
}

const m2 = (v: number) => money(v.toFixed(2));

export default function AnalyticsScreen() {
  const theme = useTheme();
  const [view, setView] = useState<ViewKey>("spending");
  const { data: settings } = useSettings();
  const todayDate = today(settings?.preferences.timezone || "Asia/Kolkata");

  const month = useAnalytics("this-month");
  // Cash flow covers the last six calendar months, which can straddle New Year.
  const thisYear = useAnalytics("this-year");
  const lastYear = useAnalytics("last-year");
  const netWorth = useNetWorth(12);
  const pace = useSpendPace(todayDate);
  const budgets = useBudgets();

  if (month.isPending) {
    return (
      <Screen title="Insights" tab scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (month.isError) {
    return (
      <Screen title="Insights" tab>
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your insights"
          body={month.error instanceof Error ? month.error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void month.refetch()}
        />
      </Screen>
    );
  }

  const refreshing = month.isRefetching || thisYear.isRefetching || netWorth.isRefetching || pace.isRefetching;
  function refreshAll() {
    void month.refetch();
    void thisYear.refetch();
    void lastYear.refetch();
    void netWorth.refetch();
    void pace.refetch();
    void budgets.refetch();
  }

  const budgetList = budgets.data ?? [];
  const overall = budgetList.find((b) => b.categoryId == null);
  // An overall budget already covers the category ones; adding both would double count.
  const budgetTotal =
    (overall ? Number(overall.amount) : budgetList.reduce((s, b) => s + Number(b.amount), 0)) || null;

  return (
    <Screen
      title="Insights"
      tab
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={theme.brandText} />}
    >
      <SegmentedControl label="View" options={VIEWS} value={view} onChange={setView} />

      {view === "spending" ? (
        <Spending data={month.data} pace={pace.data} todayDate={todayDate} budgetTotal={budgetTotal} />
      ) : view === "cashflow" ? (
        thisYear.data && lastYear.data ? (
          <CashFlow monthly={[...lastYear.data.monthly, ...thisYear.data.monthly]} todayDate={todayDate} currency={month.data.baseCurrency} />
        ) : thisYear.isError || lastYear.isError ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn't load your cash flow" body="Pull down to try again." />
        ) : (
          <ScreenSkeleton />
        )
      ) : netWorth.data ? (
        <NetWorthCard data={netWorth.data} />
      ) : netWorth.isError ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn't load your net worth" body="Pull down to try again." />
      ) : (
        <ScreenSkeleton />
      )}
    </Screen>
  );
}

// ─── Spending ────────────────────────────────────────────────────────────────

function Spending({
  data,
  pace,
  todayDate,
  budgetTotal,
}: {
  data: Analytics;
  pace: SpendPace | undefined;
  todayDate: string;
  budgetTotal: number | null;
}) {
  const theme = useTheme();
  const hidden = useHideAmounts();
  const moneyText = useMoneyText();
  const currency = data.baseCurrency;

  const spent = Number(data.totals.expenses);
  if (spent === 0 && data.topMerchants.length === 0) {
    return (
      <EmptyState
        icon="bar-chart-outline"
        title="Nothing to chart yet"
        body="Spending trends, category breakdowns and your pace against last month appear here once you've recorded some spending this month."
      />
    );
  }

  const [y, mo, d] = todayDate.split("-").map(Number) as [number, number, number];
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const ym = todayDate.slice(0, 7);
  const monthShort = monthLabel(ym);
  const projected = (spent / d) * daysInMonth;

  // Pace: spending to date against last month by the same day.
  const soFar = pace?.thisMonth[d - 1];
  const lastSameDay = pace && pace.lastMonth.length ? pace.lastMonth[Math.min(d, pace.lastMonth.length) - 1] : undefined;
  const aheadPct = soFar != null && lastSameDay ? Math.round((soFar / lastSameDay - 1) * 100) : null;

  const rows = data.categoryChange
    .filter((c) => Number(c.current) > 0)
    .sort((a, b) => Number(b.current) - Number(a.current));
  const scale = Math.max(...rows.map((r) => Math.max(Number(r.current), Number(r.previous))), 1);

  return (
    <>
      <Card style={{ gap: 4 }}>
        <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
          Spent in {monthLabel(ym, { month: "long" })} · day {d} of {daysInMonth}
        </Text>
        <Amount value={money(data.totals.expenses)} currency={currency} size="xl" tone="neutral" />
        <Text style={{ color: theme.text, fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 12 }}>
          {aheadPct == null ? null : aheadPct === 0 ? (
            "You're right on last month's pace. "
          ) : (
            <>
              You're{" "}
              <Text style={{ fontWeight: "700", color: aheadPct > 0 ? theme.expense : theme.income }}>
                {Math.abs(aheadPct)}% {aheadPct > 0 ? "ahead of" : "behind"}
              </Text>{" "}
              last month's pace.{" "}
            </>
          )}
          At this rate you'll spend about{" "}
          <Text style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>{moneyText(m2(projected), currency)}</Text> by{" "}
          {daysInMonth} {monthShort}.
        </Text>
        {pace ? (
          <>
            <PaceChart
              thisMonth={pace.thisMonth}
              lastMonth={pace.lastMonth}
              daysInMonth={pace.daysInMonth}
              budget={budgetTotal}
              budgetLabel={budgetTotal && !hidden ? `Budget ${compact(budgetTotal)}` : undefined}
              monthShort={monthShort}
              ink={theme.textMuted}
              line={theme.category[0]!}
              height={110}
              label={`Cumulative spending this month against last month${budgetTotal ? " and your budget" : ""}.`}
            />
            <View style={{ flexDirection: "row", gap: 14, marginTop: 6 }}>
              <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
                <Text style={{ color: theme.category[0] }}>━</Text> This month
              </Text>
              <Text style={[typeScale.footnote, { color: theme.textMuted }]}>┅ Last month</Text>
              {budgetTotal ? <Text style={[typeScale.footnote, { color: theme.textMuted }]}>┄ Budget</Text> : null}
            </View>
          </>
        ) : null}
      </Card>

      {rows.length > 0 ? (
        <Card style={{ gap: 0 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 6 }}>
            <Text accessibilityRole="header" style={[typeScale.title, { color: theme.text }]}>By category</Text>
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>▏= last month</Text>
          </View>
          {rows.map((row) => {
            const style = categoryStyle(row.categoryName, theme);
            const change = Number(row.change);
            const previous = Number(row.previous);
            const changeText =
              change === 0 ? "same" : `${change > 0 ? "▲" : "▼"} ${hidden ? "••" : moneyText(m2(Math.abs(change)), currency)}`;
            const spoken =
              change === 0
                ? "same as last month"
                : `${change > 0 ? "up" : "down"} ${moneyText(m2(Math.abs(change)), currency)} on last month`;
            return (
              <View
                key={row.categoryId ?? "none"}
                accessible
                accessibilityLabel={`${row.categoryName}, ${moneyText(money(row.current), currency)}, ${spoken}`}
                style={{ paddingVertical: 8, gap: 8 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <IconTile {...style} size={28} />
                  <Text numberOfLines={1} style={{ flex: 1, color: theme.text, fontSize: 15, fontWeight: "500" }}>
                    {row.categoryName}
                  </Text>
                  <Text
                    style={[
                      typeScale.footnote,
                      { fontVariant: ["tabular-nums"], color: change > 0 ? theme.expense : change < 0 ? theme.income : theme.textMuted },
                    ]}
                  >
                    {changeText}
                  </Text>
                  <Amount value={money(row.current)} currency={currency} size="sm" tone="neutral" />
                </View>
                <ProgressBar
                  percent={(Number(row.current) / scale) * 100}
                  color={style.color}
                  height={8}
                  marker={previous > 0 ? (previous / scale) * 100 : undefined}
                />
              </View>
            );
          })}
        </Card>
      ) : null}

      {data.topMerchants.length > 0 ? (
        <ListCard>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 14, paddingBottom: 6 }}>
            <Text accessibilityRole="header" style={[typeScale.title, { color: theme.text }]}>Top merchants</Text>
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>this month</Text>
          </View>
          {data.topMerchants.slice(0, 5).map((merchant, index) => (
            <View key={merchant.merchant} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}>
              <Text style={[typeScale.footnote, { color: theme.textMuted, width: 16, fontVariant: ["tabular-nums"] }]}>{index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: theme.text, fontSize: 15, fontWeight: "500" }}>{merchant.merchant}</Text>
                <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
                  {merchant.count} {merchant.count === 1 ? "transaction" : "transactions"}
                </Text>
              </View>
              <Amount value={money(merchant.total)} currency={currency} size="sm" tone="neutral" />
            </View>
          ))}
        </ListCard>
      ) : null}
    </>
  );
}

// ─── Cash flow ───────────────────────────────────────────────────────────────

function CashFlow({ monthly, todayDate, currency }: { monthly: Analytics["monthly"]; todayDate: string; currency: string }) {
  const theme = useTheme();
  const hidden = useHideAmounts();
  const moneyText = useMoneyText();
  const [width, setWidth] = useState(0);

  // The six calendar months ending this one; a month with no rows really was zero.
  const [y, mo] = todayDate.split("-").map(Number) as [number, number];
  const byMonth = new Map(monthly.map((p) => [p.month, p]));
  const months = Array.from({ length: 6 }, (_, i) => {
    const key = new Date(Date.UTC(y, mo - 6 + i, 1)).toISOString().slice(0, 7);
    const p = byMonth.get(key);
    return { key, income: Number(p?.income ?? 0), expenses: Number(p?.expenses ?? 0) };
  });
  const income = months.reduce((s, p) => s + p.income, 0);
  const net = months.reduce((s, p) => s + p.income - p.expenses, 0);
  const max = Math.max(...months.map((p) => Math.max(p.income, p.expenses)));

  if (max === 0) {
    return (
      <EmptyState
        icon="bar-chart-outline"
        title="Nothing to chart yet"
        body="Income against spending, month by month, appears here once you've recorded some activity."
      />
    );
  }

  const active = months.filter((p) => p.income || p.expenses);
  const leanest = active.length > 1 ? active.reduce((a, p) => (p.income - p.expenses < a.income - a.expenses ? p : a)) : null;
  const keep = income > 0 ? Math.round((net / income) * 100) : null;
  const short = (v: number) => (hidden ? "••" : compact(v));

  const h = 130;
  const gw = width / months.length;
  const bw = Math.min(16, (gw - 14) / 2);
  const Y = (v: number) => h - (v / max) * h;

  return (
    <>
      <Card style={{ gap: 4 }}>
        <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Saved in the last 6 months</Text>
        <Amount value={m2(net)} currency={currency} size="xl" />
        <Text style={{ color: theme.text, fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 14 }}>
          {keep == null
            ? "No income recorded in these months. "
            : keep >= 0
              ? <>You keep about <Text style={{ fontWeight: "700" }}>{hidden ? "••" : `${keep}%`}</Text> of what you earn. </>
              : <>You spent <Text style={{ fontWeight: "700" }}>{hidden ? "••" : `${-keep}%`}</Text> more than you earned. </>}
          {leanest ? `${monthLabel(leanest.key, { month: "long" })} was your leanest month.` : ""}
        </Text>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Income and spending by month. ${months
            .map((p) => `${monthLabel(p.key, { month: "long" })}: in ${moneyText(m2(p.income), currency)}, out ${moneyText(m2(p.expenses), currency)}`)
            .join(". ")}.`}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: h + 20 }}
        >
          {width > 0 ? (
            <Svg width={width} height={h + 20}>
              {[0, 0.5, 1].map((f) => (
                <Line key={f} x1={0} x2={width} y1={h * f} y2={h * f} stroke={theme.border} />
              ))}
              {months.map((p, i) => {
                const latest = i === months.length - 1;
                const x0 = gw * i + (gw - (bw * 2 + 4)) / 2;
                return [p.income, p.expenses].map((v, j) => (
                  <Rect
                    key={`${p.key}-${j}`}
                    x={x0 + j * (bw + 4)}
                    y={v ? Y(v) : h}
                    width={bw}
                    height={v ? Math.max(h - Y(v), 2) : 0}
                    rx={Math.min(5, bw / 2)}
                    fill={j === 0 ? theme.income : theme.expense}
                    opacity={latest ? 1 : 0.75}
                  />
                )).concat(
                  <SvgText
                  fontFamily={svgFont}
                    key={`${p.key}-l`}
                    x={gw * i + gw / 2}
                    y={h + 16}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={latest ? "700" : "500"}
                    fill={theme.textMuted}
                  >
                    {monthLabel(p.key)}
                  </SvgText>,
                );
              })}
            </Svg>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", gap: 14, marginTop: 6 }}>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
            <Text style={{ color: theme.income }}>■</Text> Income
          </Text>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
            <Text style={{ color: theme.expense }}>■</Text> Spending
          </Text>
        </View>
      </Card>

      <ListCard>
        {months
          .slice(-3)
          .reverse()
          .map((p) => (
            <View key={p.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}>
              <Text style={[typeScale.sub, { color: theme.text, flex: 1 }]}>{monthLabel(p.key, { month: "short", year: "numeric" })}</Text>
              <Text style={[typeScale.footnote, { color: theme.textMuted, fontVariant: ["tabular-nums"] }]}>
                {short(p.income)} in · {short(p.expenses)} out
              </Text>
              <Amount value={m2(p.income - p.expenses)} currency={currency} size="sm" showSign />
            </View>
          ))}
      </ListCard>
    </>
  );
}

// ─── Net worth ───────────────────────────────────────────────────────────────

function NetWorthCard({ data }: { data: NetWorth }) {
  const theme = useTheme();
  const router = useRouter();
  const moneyText = useMoneyText();
  const [width, setWidth] = useState(0);

  const values = data.history.map((p) => Number(p.netWorth));
  const first = data.history[0];
  const change = first ? Number(data.netWorth) - Number(first.netWorth) : 0;
  const since = first ? monthLabel(first.month, { month: "short", year: "numeric" }) : "";
  const changeText = moneyText(m2(Math.abs(change)), data.baseCurrency);

  const h = 100;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const X = (i: number) => (values.length > 1 ? (i / (values.length - 1)) * width : 0);
  const Y = (v: number) => h - ((v - min) / span) * h;
  const line = values.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  const labels = data.history.length > 2 ? [0, Math.floor(last / 2), last] : data.history.map((_, i) => i);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Net worth ${moneyText(money(data.netWorth), data.baseCurrency)}, ${
        change === 0 ? "unchanged" : `${change > 0 ? "up" : "down"} ${changeText}`
      } since ${since}. Opens the full breakdown.`}
      onPress={() => router.push("/net-worth")}
      style={({ pressed }) => [theme.card, { paddingVertical: 18, paddingHorizontal: 20, gap: 4, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Net worth</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          <Text style={[typeScale.footnote, { color: theme.brandText, fontWeight: "600" }]}>Open</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.brandText} />
        </View>
      </View>
      <Amount value={money(data.netWorth)} currency={data.baseCurrency} size="xl" tone="neutral" />
      {first ? (
        <Text style={[typeScale.footnote, { color: theme.textMuted, marginBottom: 12 }]}>
          {change === 0 ? (
            "Unchanged"
          ) : (
            <Text style={{ color: change > 0 ? theme.income : theme.expense, fontWeight: "700" }}>
              {change > 0 ? "▲" : "▼"} {changeText}
            </Text>
          )}{" "}
          since {since}
        </Text>
      ) : null}
      {values.length > 1 ? (
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: h + 20 }}>
          {width > 0 ? (
            <Svg width={width} height={h + 20} style={{ overflow: "visible" }}>
              <Path d={`${line} L${X(last)} ${Y(0)} L0 ${Y(0)}Z`} fill={theme.category[0]} fillOpacity={0.15} />
              <Path d={line} fill="none" stroke={theme.category[0]} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              <Circle cx={X(last)} cy={Y(values[last]!)} r={5} fill={theme.category[0]} />
              <Line x1={0} x2={width} y1={Y(0)} y2={Y(0)} stroke={theme.textMuted} strokeOpacity={0.3} />
              {labels.map((i, k) => (
                <SvgText
                  fontFamily={svgFont}
                  key={i}
                  x={X(i)}
                  y={h + 16}
                  fontSize={11}
                  fill={theme.textMuted}
                  textAnchor={k === 0 ? "start" : k === labels.length - 1 ? "end" : "middle"}
                >
                  {monthLabel(data.history[i]!.month)}
                </SvgText>
              ))}
            </Svg>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}
