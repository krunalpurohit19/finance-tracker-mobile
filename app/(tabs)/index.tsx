import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { money, negate, today } from "@finance/domain";

import { Amount, formatMoneySafe, toggleHideAmounts, useHideAmounts, useLocale } from "../../src/components/Amount";
import { ListCard, SectionTitle } from "../../src/components/Card";
import { EmptyState } from "../../src/components/EmptyState";
import { IconTile } from "../../src/components/IconTile";
import { InsightBanner, buildInsights } from "../../src/components/InsightBanner";
import { Screen } from "../../src/components/Screen";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { TAB_BAR_SPACE } from "../../src/components/TabBar";
import { TransactionRow } from "../../src/components/TransactionRow";
import { dueStatus } from "../../src/components/UpcomingPaymentCard";
import { categoryStyle } from "../../src/components/categoryStyle";
import { PaceChart } from "../../src/components/charts/PaceChart";
import { Sparkline } from "../../src/components/charts/Sparkline";
import { useBudgets } from "../../src/features/budgets/queries";
import { useDashboard, useSpendPace, type Dashboard } from "../../src/features/dashboard/queries";
import { useNetWorth } from "../../src/features/networth/queries";
import { useRecurring, useUpcomingRecurring } from "../../src/features/recurring/queries";
import { useGoals } from "../../src/features/savings/queries";
import { useSettings } from "../../src/features/settings/queries";
import { useSession } from "../../src/lib/auth-client";
import { fit, gutter, type as typeScale, useTheme } from "../../src/theme/tokens";

const HERO_INK = "#E6E4FF";

export default function DashboardScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const hidden = useHideAmounts();
  const { data: session } = useSession();
  const { data: settings } = useSettings();
  const todayDate = today(settings?.preferences.timezone || "Asia/Kolkata");
  const { data, isPending, isError, error, refetch, isRefetching, dataUpdatedAt } = useDashboard("this-month");

  // Everything below the hero is an extra: each block stays away until it loads.
  const budgets = useBudgets();
  const upcoming = useUpcomingRecurring();
  const recurring = useRecurring();
  const goals = useGoals();
  const netWorth = useNetWorth(6);
  const pace = useSpendPace(todayDate);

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
      <Screen>
        <View style={{ paddingTop: insets.top }}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Couldn't load your dashboard"
            body={error instanceof Error ? error.message : "Something went wrong."}
            actionLabel="Try again"
            onAction={() => void refetch()}
          />
        </View>
      </Screen>
    );
  }

  const currency = data.baseCurrency;
  const fmt = (v: number) => (hidden ? "••" : formatMoneySafe(money(v.toFixed(2)), { currency, locale }));
  const hasActivity = data.recentTransactions.length > 0 || Number(data.income) !== 0 || Number(data.expenses) !== 0;
  const fullName = session?.user.name?.trim() || "";
  const firstName = fullName.split(/\s+/)[0];
  const initials = fullName.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "•";

  // Safe to spend = this month's income − spending − bills still due this month − goal contributions.
  const [y, mo, d] = todayDate.split("-").map(Number) as [number, number, number];
  const monthEnd = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const daysLeft = daysInMonth - d + 1;
  const billsDue = (recurring.data ?? [])
    .filter((r) => r.isActive && r.type === "EXPENSE" && r.nextOccurrence <= monthEnd)
    .reduce((s, r) => s + Number(r.amount), 0);
  const goalsMonthly = (goals.data ?? [])
    .filter((g) => !g.achieved && !g.archived && g.requiredMonthly)
    .reduce((s, g) => s + Number(g.requiredMonthly), 0);
  const safe = Number(data.income) - Number(data.expenses) - billsDue - goalsMonthly;
  // Only an overall budget is comparable with all spending; category budgets leave rent etc. out.
  const budgetTotal = Number((budgets.data ?? []).find((b) => b.categoryId == null)?.amount ?? 0) || null;
  const monthShort = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  const saved = data.savingsRate == null ? "—" : hidden ? "••" : `${Math.round(data.savingsRate)}%`;
  const owed = Math.abs(Number(data.liabilities));
  const nwHistory = netWorth.data?.history.map((p) => Number(p.netWorth)) ?? [];
  const nwChange = netWorth.data?.monthChangePercent;
  const synced = Date.now() - dataUpdatedAt < 60_000 ? "Synced just now" : `Synced ${Math.round((Date.now() - dataUpdatedAt) / 60_000)} min ago`;

  function refreshAll() {
    void refetch();
    void budgets.refetch();
    void upcoming.refetch();
    void recurring.refetch();
    void goals.refetch();
    void netWorth.refetch();
    void pace.refetch();
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: insets.top + 8, paddingBottom: TAB_BAR_SPACE + insets.bottom, gap: 12 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refreshAll} tintColor={theme.brandText} />}
    >
      {/* Greeting + trust cue */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
        onPress={() => router.push("/settings")}
        style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: theme.brandSoft }}>
          <Text style={{ color: theme.brandText, fontWeight: "700", fontSize: 15 }}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[typeScale.title, { color: theme.text }]}>
            {greeting()}{firstName ? `, ${firstName}` : ""}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.income }} />
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>{synced}</Text>
          </View>
        </View>
      </Pressable>

      {/* Hero: Safe to spend, with the hide-amounts eye inside the card */}
      <View style={{ backgroundColor: theme.brand, borderRadius: 28, paddingTop: 16, paddingBottom: 14, paddingLeft: 22, paddingRight: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={[typeScale.label, { color: HERO_INK }]}>Safe to spend</Text>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: hidden }}
            accessibilityLabel="Hide amounts"
            onPress={toggleHideAmounts}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" }}
          >
            <Ionicons name={hidden ? "eye-off-outline" : "eye-outline"} size={20} color="#fff" />
          </Pressable>
        </View>
        <Text
          accessibilityLabel={hidden ? "Amount hidden" : fmt(safe)}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.4}
          style={[typeScale.hero, { color: "#fff", marginTop: -4 }]}
        >
          <Text style={{ fontSize: fit(26), color: HERO_INK, fontWeight: "600" }}>{safe < 0 ? "−₹" : "₹"}</Text>
          {hidden ? "••••••" : fmt(Math.abs(safe)).replace(/^[^\d]+/, "")}
        </Text>
        <Text style={[typeScale.footnote, { color: HERO_INK }]}>
          {fmt(Math.round(Math.max(safe, 0) / daysLeft))} a day · {daysLeft} days left · after bills & goals
        </Text>

        {pace.data ? (
          <>
            <View style={{ flexDirection: "row", gap: 14, marginTop: 12, marginBottom: 2 }}>
              <Text style={{ color: HERO_INK, fontSize: 12, fontWeight: "500" }}>━ This month</Text>
              <Text style={{ color: HERO_INK, fontSize: 12, fontWeight: "500" }}>┅ Last month</Text>
            </View>
            <PaceChart
              thisMonth={pace.data.thisMonth}
              lastMonth={pace.data.lastMonth}
              daysInMonth={pace.data.daysInMonth}
              budget={budgetTotal}
              budgetLabel={budgetTotal && !hidden ? `Budget ${compact(budgetTotal)}` : undefined}
              monthShort={monthShort}
              ink="#FFFFFF"
              line="#FFFFFF"
              label={`Spending so far this month against last month${budgetTotal ? " and your budget" : ""}.`}
            />
          </>
        ) : null}

        <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
          {[
            ["In", fmt(Number(data.income))],
            ["Out", hidden ? "••" : formatMoneySafe(negate(money(data.expenses)), { currency, locale })],
            ["Saved", saved],
          ].map(([k, v]) => (
            <View key={k} style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12 }}>
              <Text style={{ color: HERO_INK, fontSize: 12, lineHeight: 16 }}>{k}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: "#fff", fontSize: 15, lineHeight: 20, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                {v}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {data.unconvertedAccounts.length > 0 ? <UnconvertedNotice data={data} /> : null}

      {/* Bento tiles: side by side, stacked when the phone is too narrow for two. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Total balance. Opens accounts."
          onPress={() => router.push("/accounts")}
          style={[theme.card, { flexGrow: 1, flexBasis: 150, paddingVertical: 14, paddingHorizontal: 16, gap: 4 }]}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Total balance</Text>
            <Ionicons name="chevron-forward" size={16} color={theme.brandText} />
          </View>
          <Amount value={money(data.totalBalance)} currency={currency} size="lg" tone="neutral" />
          <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted, marginTop: 2 }]}>
            {owed > 0 ? `${hidden ? "••" : compact(owed)} owed` : "Nothing owed"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Net worth. Opens the net worth breakdown."
          onPress={() => router.push("/net-worth")}
          style={[theme.card, { flexGrow: 1, flexBasis: 150, paddingTop: 14, paddingBottom: 8, paddingHorizontal: 16, gap: 4 }]}
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
            <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>Net worth</Text>
            {nwChange != null ? (
              <View style={{ borderRadius: 999, paddingHorizontal: 8, height: 22, justifyContent: "center", backgroundColor: nwChange >= 0 ? theme.incomeSoft : theme.expenseSoft }}>
                <Text style={{ color: nwChange >= 0 ? theme.income : theme.expense, fontSize: 12, fontWeight: "600" }}>
                  {nwChange >= 0 ? "▲" : "▼"} {Math.abs(nwChange).toFixed(1)}%
                </Text>
              </View>
            ) : null}
          </View>
          <Amount value={money(data.netWorth)} currency={currency} size="lg" tone="neutral" />
          {nwHistory.length > 1 ? <Sparkline values={nwHistory} height={28} color={theme.income} area /> : null}
        </Pressable>
      </View>

      <InsightBanner insights={buildInsights(data, budgets.data)} />

      {upcoming.data && upcoming.data.length > 0 ? (
        <>
          <SectionTitle action={<SeeAll label="All recurring" onPress={() => router.push("/recurring")} />}>Upcoming</SectionTitle>
          <ListCard>
            {upcoming.data.slice(0, 2).map((rule) => {
              const style = categoryStyle(rule.categoryName, theme);
              const due = dueStatus(rule.nextOccurrence, todayDate, theme);
              return (
                <Pressable key={rule.id} onPress={() => router.push("/recurring")} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingVertical: 8 }}>
                  <IconTile {...style} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[typeScale.sub, { color: theme.text }]}>{rule.name}</Text>
                    <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>
                      {rule.categoryName ?? "Transfer"} · {rule.accountName}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Amount
                      value={rule.type === "EXPENSE" ? negate(money(rule.amount)) : money(rule.amount)}
                      currency={rule.currency}
                      size="sm"
                      tone={rule.type === "INCOME" ? "income" : "neutral"}
                      showSign={rule.type === "INCOME"}
                    />
                    <Text style={[typeScale.footnote, { color: due.color === theme.textSubtle ? theme.textMuted : due.color }]}>{due.label}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ListCard>
        </>
      ) : null}

      {data.recentTransactions.length > 0 ? (
        <>
          <SectionTitle action={<SeeAll label="All activity" onPress={() => router.push("/(tabs)/transactions")} />}>
            Recent activity
          </SectionTitle>
          <ListCard>
            {data.recentTransactions.slice(0, 3).map((tx) => (
              <TransactionRow key={tx.id} tx={tx} showDate />
            ))}
          </ListCard>
        </>
      ) : null}

      {!hasActivity ? (
        <EmptyState
          icon="sparkles-outline"
          title="Nothing recorded yet"
          body="Add your first transaction and this screen fills in. Every figure here is calculated from your ledger — nothing is estimated."
          actionLabel="Add a transaction"
          onAction={() => router.push("/transaction/new")}
        />
      ) : null}
    </ScrollView>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** ₹52k, ₹1.2L: for chart labels and captions. */
function compact(v: number): string {
  return v >= 100000 ? `₹${(v / 100000).toFixed(1).replace(/\.0$/, "")}L` : `₹${Math.round(v / 1000)}k`;
}

function SeeAll({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} hitSlop={12} style={{ minHeight: 32, justifyContent: "center" }}>
      <Text style={{ color: theme.brandText, fontSize: 15, fontWeight: "600" }}>See all</Text>
    </Pressable>
  );
}

/**
 * Missing exchange rates understate every converted total, so this says so
 * plainly rather than letting the user read a wrong number as a right one.
 */
function UnconvertedNotice({ data }: { data: Dashboard }) {
  const theme = useTheme();
  const names = data.unconvertedAccounts.map((a) => `${a.name} (${a.currency})`).join(", ");

  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 14, borderRadius: 22, backgroundColor: theme.warningSoft }}>
      <Ionicons name="alert-circle-outline" size={19} color={theme.warning} />
      <Text style={{ color: theme.text, fontSize: 13, lineHeight: 19, flex: 1 }}>
        Not included in these totals: {names}. Add an exchange rate to {data.baseCurrency} to count it.
      </Text>
    </View>
  );
}
