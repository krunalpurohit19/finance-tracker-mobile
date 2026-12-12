import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { money } from "@finance/domain";

import { Amount, useMoneyText } from "../../src/components/Amount";
import { Button } from "../../src/components/Button";
import { ListCard } from "../../src/components/Card";
import { IconTile } from "../../src/components/IconTile";
import { Screen } from "../../src/components/Screen";
import { useAccounts } from "../../src/features/accounts/queries";
import { useBudgets } from "../../src/features/budgets/queries";
import { useNetWorth } from "../../src/features/networth/queries";
import { useRecurring } from "../../src/features/recurring/queries";
import { useGoals } from "../../src/features/savings/queries";
import { useSettings } from "../../src/features/settings/queries";
import { signOut, useSession } from "../../src/lib/auth-client";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

type Href = "/accounts" | "/budgets" | "/savings" | "/recurring" | "/net-worth" | "/settings";

export default function MoreScreen() {
  const theme = useTheme();
  const router = useRouter();
  const moneyText = useMoneyText();
  const { data: session } = useSession();
  const settings = useSettings().data;
  const accounts = useAccounts().data;
  const budgets = useBudgets().data;
  const goals = useGoals().data;
  const recurring = useRecurring().data;
  const netWorth = useNetWorth(6).data;
  const [signingOut, setSigningOut] = useState(false);

  async function doSignOut() {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    router.replace("/(auth)/sign-in");
  }

  function onSignOut() {
    // Signing out is easy to hit by accident and costs a sign-in to undo.
    if (Platform.OS === "web") {
      if (globalThis.confirm?.("Sign out of Finance Tracker?")) void doSignOut();
      return;
    }
    Alert.alert("Sign out?", "You'll need your email and password to sign back in.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void doSignOut() },
    ]);
  }

  const name = session?.user.name?.trim() || "Signed in";
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const base = settings?.preferences.baseCurrency ?? "INR";
  const balance = (accounts ?? []).reduce((s, a) => s + Number(a.balance), 0);
  const over = (budgets ?? []).filter((b) => b.status === "EXCEEDED").length;
  const activeGoals = (goals ?? []).filter((g) => !g.archived);
  const goalPct = activeGoals.length
    ? Math.round(activeGoals.reduce((s, g) => s + (g.progress ?? 0), 0) / activeGoals.length)
    : null;
  const monthlyRecurring = (recurring ?? [])
    .filter((r) => r.isActive && r.type === "EXPENSE" && r.frequency === "MONTHLY")
    .reduce((s, r) => s + Number(r.amount) / r.interval, 0);

  const tiles: { href: Href; icon: keyof typeof Ionicons.glyphMap; label: string; status: string; tone: "brand" | "bad" | "good" | "warn" }[] = [
    { href: "/accounts", icon: "wallet-outline", label: "Accounts", status: accounts ? `${moneyText(money(balance.toFixed(2)), base)} · ${accounts.length}` : "Where money is held", tone: "brand" },
    { href: "/budgets", icon: "pie-chart-outline", label: "Budgets", status: budgets ? (over ? `${over} over budget` : `${budgets.length} on track`) : "Monthly limits", tone: over ? "bad" : "brand" },
    { href: "/savings", icon: "leaf-outline", label: "Savings", status: goals ? `${activeGoals.length} goals${goalPct != null ? ` · ${goalPct}%` : ""}` : "Goals", tone: "good" },
    { href: "/recurring", icon: "repeat-outline", label: "Recurring", status: recurring ? `${moneyText(money(monthlyRecurring.toFixed(2)), base)} / month` : "Bills & salary", tone: "warn" },
  ];
  const tone = (t: (typeof tiles)[number]["tone"]) =>
    t === "bad" ? [theme.expense, theme.expenseSoft] : t === "good" ? [theme.income, theme.incomeSoft] : t === "warn" ? [theme.warning, theme.warningSoft] : [theme.brandText, theme.brandSoft];

  return (
    <Screen title="More" tab>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}. Opens your profile.`}
        onPress={() => router.push("/settings/profile")}
        style={[theme.card, { flexDirection: "row", alignItems: "center", gap: 14, padding: 18 }]}
      >
        <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: theme.brand }}>
          <Text style={{ color: theme.onBrand, fontWeight: "700", fontSize: 20 }}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typeScale.title, { color: theme.text }]}>{name}</Text>
          <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>{session?.user.email}</Text>
        </View>
        {settings?.profile.emailVerified ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 24, paddingHorizontal: 10, borderRadius: 999, backgroundColor: theme.incomeSoft }}>
            <Ionicons name="checkmark" size={14} color={theme.income} />
            <Text style={{ color: theme.income, fontSize: 12, fontWeight: "600" }}>Verified</Text>
          </View>
        ) : null}
      </Pressable>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {tiles.map((t) => {
          const [fg, bg] = tone(t.tone);
          return (
            <Pressable
              key={t.href}
              accessibilityRole="button"
              accessibilityLabel={`${t.label}. ${t.status}.`}
              onPress={() => router.push(t.href)}
              style={[theme.card, { width: "47.5%", flexGrow: 1, padding: 16, gap: 14 }]}
            >
              <IconTile icon={t.icon} color={fg} background={bg} />
              <View>
                <Text style={[typeScale.title, { color: theme.text }]}>{t.label}</Text>
                <Text numberOfLines={1} style={[typeScale.footnote, { color: t.tone === "bad" ? theme.expense : theme.textMuted }]}>{t.status}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <ListCard>
        {([
          ["/net-worth", "trending-up-outline", "Net worth"],
          ["/settings", "settings-outline", "Settings"],
        ] as const).map(([href, icon, label]) => (
          <Pressable key={href} accessibilityRole="button" onPress={() => router.push(href)} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60 }}>
            <IconTile icon={icon} color={theme.text} background={theme.fill} />
            <Text style={[typeScale.sub, { color: theme.text, flex: 1 }]}>{label}</Text>
            {href === "/net-worth" && netWorth ? (
              <Amount value={money(netWorth.netWorth)} currency={netWorth.baseCurrency} size="sm" tone="neutral" />
            ) : null}
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </Pressable>
        ))}
      </ListCard>

      <Button label="Sign out" variant="destructive" onPress={onSignOut} loading={signingOut} />
    </Screen>
  );
}
