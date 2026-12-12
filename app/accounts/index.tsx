import { Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { absolute, isNegative, money, sum, type Money } from "@finance/domain";

import { Amount } from "../../src/components/Amount";
import { GroupLabel, ListCard } from "../../src/components/Card";
import { EmptyState } from "../../src/components/EmptyState";
import { IconTile } from "../../src/components/IconTile";
import { Screen } from "../../src/components/Screen";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { tint } from "../../src/components/categoryStyle";
import { useAccounts, type Account } from "../../src/features/accounts/queries";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

const TYPES: Record<string, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  BANK: { icon: "business-outline", label: "Bank" },
  CASH: { icon: "cash-outline", label: "Cash" },
  WALLET: { icon: "wallet-outline", label: "Wallet" },
  CREDIT_CARD: { icon: "card-outline", label: "Credit card" },
  INVESTMENT: { icon: "trending-up-outline", label: "Investment" },
  OTHER: { icon: "ellipse-outline", label: "Other" },
};

/**
 * Totals are only shown per currency.
 *
 * Adding a USD balance to an INR one requires a conversion rate, and inventing
 * one would be worse than showing two numbers. Cross-currency net worth lives
 * on the Net worth screen, where the rate is explicit.
 */
function totalsByCurrency(accounts: Account[]) {
  const groups = new Map<string, Account[]>();
  for (const account of accounts) groups.set(account.currency, [...(groups.get(account.currency) ?? []), account]);
  return [...groups.entries()].map(([currency, list]) => ({
    currency,
    total: sum(list.map((a) => money(a.balance))),
    assets: sum(list.filter((a) => a.class === "ASSET").map((a) => money(a.balance))),
    // Liability balances are stored negative; "Owed" is shown as a positive figure.
    owed: absolute(sum(list.filter((a) => a.class === "LIABILITY").map((a) => money(a.balance)))),
  }));
}

export default function AccountsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { data: accounts, isPending, isError, error, refetch, isRefetching } = useAccounts();
  const add = { label: "Add account", onPress: () => router.push("/accounts/new") };

  if (isPending) {
    return (
      <Screen title="Accounts" scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title="Accounts">
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your accounts"
          body={error instanceof Error ? error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void refetch()}
        />
      </Screen>
    );
  }

  if (accounts.length === 0) {
    return (
      <Screen title="Accounts" action={add}>
        <EmptyState
          icon="wallet-outline"
          title="No accounts yet"
          body="Add the places your money actually sits — a bank account, cash in your wallet, a credit card. Balances are calculated from your transactions."
          actionLabel="Add an account"
          onAction={add.onPress}
        />
      </Screen>
    );
  }

  const totals = totalsByCurrency(accounts);
  const single = totals.length === 1 ? totals[0]! : null;
  const assets = accounts.filter((a) => a.class === "ASSET");
  const liabilities = accounts.filter((a) => a.class === "LIABILITY");
  // One colour per asset account, shared by its icon tile and its bar segment.
  const colorOf = (account: Account) =>
    account.class === "LIABILITY" ? theme.expense : theme.category[assets.indexOf(account) % 5]!;

  const row = (account: Account) => {
    const type = TYPES[account.type] ?? TYPES.OTHER!;
    const color = colorOf(account);
    const caption = [
      type.label,
      account.last4 ? `••${account.last4}` : account.institution,
      single ? null : account.currency,
      account.isDefault ? "Default" : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <Pressable
        key={account.id}
        accessibilityRole="button"
        accessibilityLabel={`${account.name}, ${caption}`}
        onPress={() => router.push(`/accounts/${account.id}`)}
        style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 10 }}
      >
        <IconTile icon={type.icon} color={color} background={tint(color)} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typeScale.sub, { color: theme.text }]}>
            {account.name}
          </Text>
          <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>
            {caption}
          </Text>
        </View>
        <Amount
          value={money(account.balance)}
          currency={account.currency}
          size="sm"
          tone={isNegative(money(account.balance)) ? "expense" : "neutral"}
        />
      </Pressable>
    );
  };

  return (
    <Screen
      title="Accounts"
      action={add}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={theme.brandText} />
      }
    >
      <View style={[theme.card, { padding: 20, gap: 4 }]}>
        <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
          {single ? "Total balance" : "Totals by currency"}
        </Text>
        {single ? (
          <>
            <Amount value={single.total} currency={single.currency} size="xl" tone="neutral" />
            <CompositionBar
              segments={[
                ...assets.map((a) => ({ value: Number(a.balance), color: colorOf(a) })),
                { value: Number(single.owed), color: theme.expense },
              ]}
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <Split label="Assets" value={single.assets} currency={single.currency} />
              <Split label="Owed" value={single.owed} currency={single.currency} owed />
            </View>
          </>
        ) : (
          totals.map((entry) => (
            <Amount key={entry.currency} value={entry.total} currency={entry.currency} size="lg" tone="neutral" />
          ))
        )}
      </View>

      <GroupLabel>{`Assets · ${assets.length}`}</GroupLabel>
      {assets.length ? (
        <ListCard>{assets.map(row)}</ListCard>
      ) : (
        <Text style={[typeScale.footnote, { color: theme.textMuted, paddingHorizontal: 4 }]}>No asset accounts yet.</Text>
      )}

      {liabilities.length ? (
        <>
          <GroupLabel>{`Liabilities · ${liabilities.length}`}</GroupLabel>
          <ListCard>{liabilities.map(row)}</ListCard>
        </>
      ) : null}

      <View style={{ flexDirection: "row", gap: 6, justifyContent: "center", alignItems: "center", paddingTop: 4 }}>
        <Ionicons name="lock-closed-outline" size={14} color={theme.textMuted} />
        <Text style={[typeScale.footnote, { color: theme.textMuted }]}>Balances are calculated from your entries</Text>
      </View>
    </Screen>
  );
}

/** A 10pt bar: one segment per asset account, then what's owed. Figures are printed below it. */
function CompositionBar({ segments }: { segments: { value: number; color: string }[] }) {
  const visible = segments.filter((s) => s.value > 0);
  if (!visible.length) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", gap: 3, marginTop: 12, marginBottom: 8 }}
    >
      {visible.map((s, i) => (
        <View key={i} style={{ flex: s.value, backgroundColor: s.color }} />
      ))}
    </View>
  );
}

function Split({ label, value, currency, owed }: { label: string; value: Money; currency: string; owed?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
      <Text style={[typeScale.footnote, { color: theme.textMuted }]}>{label}</Text>
      <Amount value={value} currency={currency} size="sm" tone={owed ? "expense" : "neutral"} />
    </View>
  );
}
