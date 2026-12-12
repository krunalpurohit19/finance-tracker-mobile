import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { money } from "@finance/domain";

import { Amount, formatMoneySafe, useLocale, useMoneyText } from "../../src/components/Amount";
import { AmountInput } from "../../src/components/AmountInput";
import { Button } from "../../src/components/Button";
import { SectionTitle } from "../../src/components/Card";
import { Chip } from "../../src/components/Chip";
import { EmptyState } from "../../src/components/EmptyState";
import { Screen } from "../../src/components/Screen";
import { StatusPill } from "../../src/components/StatusPill";
import { showToast } from "../../src/components/Toast";
import { GoalRing } from "../../src/components/charts/GoalRing";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { useContribute, useGoals, useSavings, type Goal } from "../../src/features/savings/queries";
import { gutter, type as typeScale, useTheme } from "../../src/theme/tokens";

/** "2026-12" or "2026-12-31" → "Dec 2026". */
function monthLabel(date: string): string {
  const [y, m] = date.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const QUICK = ["1000", "5000", "10000", "15000"] as const;

export default function SavingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const moneyText = useMoneyText();
  const savings = useSavings();
  const goals = useGoals();
  const [sheetGoal, setSheetGoal] = useState<Goal | null>(null);

  if (savings.isPending || goals.isPending) {
    return (
      <Screen title="Savings" scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (savings.isError) {
    return (
      <Screen title="Savings">
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your savings"
          body={savings.error instanceof Error ? savings.error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void savings.refetch()}
        />
      </Screen>
    );
  }

  const data = savings.data;
  const currency = data.baseCurrency;
  const newGoal = () => router.push("/savings/new");

  const tiles: { label: string; value: string | null; caption: string }[] = [
    {
      label: "This month",
      value: data.thisMonth,
      caption: data.thisMonthRate == null ? "— rate" : `${data.thisMonthRate.toFixed(0)}% rate`,
    },
    { label: "Average", value: data.averageMonthly, caption: "per month" },
    { label: "Best", value: data.best?.saved ?? null, caption: data.best ? monthLabel(data.best.month) : "—" },
  ];

  return (
    <Screen
      title="Savings"
      refreshControl={
        <RefreshControl
          refreshing={savings.isRefetching || goals.isRefetching}
          onRefresh={() => {
            void savings.refetch();
            void goals.refetch();
          }}
          tintColor={theme.brandText}
        />
      }
    >
      <View style={[theme.card, { padding: 20, gap: 2 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Saved since you started</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="How this is worked out"
            hitSlop={12}
            onPress={() =>
              Alert.alert(
                "Saved since you started",
                "Everything you've earned, less everything you've spent. Money you already had when you started isn't counted here.",
              )
            }
            style={{ padding: 4 }}
          >
            <Ionicons name="information-circle-outline" size={16} color={theme.textMuted} />
          </Pressable>
        </View>
        <Amount value={money(data.lifetime)} currency={currency} size="xl" />

        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          {tiles.map((t) => (
            <View key={t.label} style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 14, padding: 12, gap: 2 }}>
              <Text style={[typeScale.footnote, { color: theme.textMuted }]}>{t.label}</Text>
              {t.value ? (
                <Amount value={money(t.value)} currency={currency} size="sm" tone="neutral" />
              ) : (
                <Text style={[typeScale.amount, { color: theme.textMuted }]}>—</Text>
              )}
              <Text numberOfLines={1} style={{ color: theme.textMuted, fontSize: 12, lineHeight: 16 }}>
                {t.caption}
              </Text>
            </View>
          ))}
        </View>

        {data.worst ? (
          <Text style={[typeScale.footnote, { color: theme.textMuted, marginTop: 10 }]}>
            Lowest month: {monthLabel(data.worst.month)} · {moneyText(money(data.worst.saved), currency)}
          </Text>
        ) : null}
      </View>

      <SectionTitle
        action={
          <Pressable
            accessibilityRole="button"
            onPress={newGoal}
            hitSlop={8}
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}
          >
            <Text style={{ color: theme.brandText, fontSize: 15, fontWeight: "600" }}>+ New goal</Text>
          </Pressable>
        }
      >
        Goals
      </SectionTitle>

      {goals.data && goals.data.length > 0 ? (
        goals.data.map((goal) => (
          <GoalCard key={goal.id} goal={goal} currency={currency} onAdd={() => setSheetGoal(goal)} />
        ))
      ) : (
        <EmptyState
          icon="flag-outline"
          title="No goals yet"
          body="Set a target — an emergency fund, a laptop, a trip — and track what you've set aside toward it. Contributions record intent; they don't move money on their own."
          actionLabel="Add a goal"
          onAction={newGoal}
        />
      )}

      {sheetGoal ? <AddMoneySheet goal={sheetGoal} currency={currency} onClose={() => setSheetGoal(null)} /> : null}
    </Screen>
  );
}

function GoalCard({ goal, currency, onAdd }: { goal: Goal; currency: string; onAdd: () => void }) {
  const theme = useTheme();
  const moneyText = useMoneyText();
  const ringColor = goal.overdue && !goal.achieved ? theme.warning : theme.income;

  const caption = goal.achieved
    ? "Target reached"
    : goal.overdue
      ? `${moneyText(money(goal.remaining), currency)} to go`
      : goal.requiredMonthly && goal.targetDate
        ? `${moneyText(money(goal.requiredMonthly), currency)}/mo · by ${monthLabel(goal.targetDate)}`
        : `${moneyText(money(goal.remaining), currency)} to go`;

  return (
    <View style={[theme.card, { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 16, paddingHorizontal: 18 }]}>
      {/* Over-funding is reported honestly in the numbers; only the ring is clamped. */}
      <GoalRing progress={goal.progress} color={ringColor} size={60} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={1} style={[typeScale.sub, { color: theme.text, flexShrink: 1 }]}>
            {goal.name}
          </Text>
          {goal.achieved ? (
            <StatusPill label="Reached" tone="good" icon="checkmark-circle" />
          ) : goal.overdue ? (
            <StatusPill label="Past due" tone="warn" icon="time" />
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 5 }}>
          <Amount value={money(goal.saved)} currency={currency} size="md" tone="neutral" />
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
            of {moneyText(money(goal.targetAmount), currency)}
          </Text>
        </View>
        <Text numberOfLines={2} style={[typeScale.footnote, { color: theme.textMuted }]}>
          {caption}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add money to ${goal.name}`}
        onPress={onAdd}
        hitSlop={{ top: 4, bottom: 4 }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          minHeight: 36,
          paddingHorizontal: 12,
          borderRadius: 999,
          backgroundColor: theme.incomeSoft,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Ionicons name="add" size={16} color={theme.income} />
        <Text style={{ color: theme.income, fontSize: 14, fontWeight: "600" }}>Add</Text>
      </Pressable>
    </View>
  );
}

/** Bottom sheet: one amount on the phone's decimal keyboard, quick chips, one button. */
function AddMoneySheet({ goal, currency, onClose }: { goal: Goal; currency: string; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const moneyText = useMoneyText();
  const contribute = useContribute(goal.id);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const value = amount.replace(/\.$/, ""); // "12." while typing → "12"
    if (!(Number(value) > 0)) {
      setError("Enter an amount above zero.");
      return;
    }
    setError(null);
    contribute.mutate(value, {
      onSuccess: () => {
        showToast(`${moneyText(money(value), currency)} added to ${goal.name}`);
        onClose();
      },
      onError: (e) => setError(e instanceof Error ? e.message : "Couldn't add that. Please try again."),
    });
  }

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: theme.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingHorizontal: gutter,
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            gap: 14,
          }}
        >
          <View style={{ alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: theme.border }} />
          <Text accessibilityRole="header" style={[typeScale.title, { color: theme.text }]}>
            Add to {goal.name}
          </Text>
          <AmountInput value={amount} onChange={setAmount} currency={currency} />
          <View accessibilityRole="radiogroup" accessibilityLabel="Quick amounts" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {QUICK.map((v) => (
              <Chip
                key={v}
                label={formatMoneySafe(money(v), { currency, locale })}
                selected={amount === v}
                onPress={() => setAmount(v)}
              />
            ))}
          </View>
          {error ? <Text style={[typeScale.footnote, { color: theme.expense }]}>{error}</Text> : null}
          <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
            Records money set aside for this goal. It doesn&apos;t move money between accounts.
          </Text>
          <Button label="Add money" onPress={submit} loading={contribute.isPending} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
