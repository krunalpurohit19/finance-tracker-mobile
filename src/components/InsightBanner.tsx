import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { Pressable, Text, View } from "react-native";

import type { BudgetProgress } from "../features/budgets/queries";
import type { Dashboard } from "../features/dashboard/queries";
import { toneColors, type PillTone } from "./StatusPill";
import { useTheme } from "../theme/tokens";

export interface Insight {
  id: string;
  text: string;
  tone?: PillTone;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Where "Review" goes. */
  href?: Href;
}

/**
 * One plain sentence at a time, from simple rules over figures the server
 * already calculated — the worst news first. No amounts, so nothing here
 * needs hiding when amounts are hidden.
 */
export function buildInsights(dashboard: Dashboard, budgets: BudgetProgress[] | undefined): Insight[] {
  const insights: Insight[] = [];
  const name = (b: BudgetProgress) => b.categoryName ?? "overall";

  for (const b of budgets ?? []) {
    if (b.status === "EXCEEDED") {
      insights.push({ id: `over-${b.id}`, text: `You've gone over your ${name(b)} budget this month.`, tone: "warn", icon: "warning-outline", href: "/budgets" });
    }
  }
  for (const b of budgets ?? []) {
    if (b.status === "NEAR_LIMIT" && b.percentUsed != null) {
      insights.push({
        id: `near-${b.id}`,
        text: `Your ${name(b)} budget is ${b.percentUsed.toFixed(0)}% used. Go easy for the rest of the month.`,
        tone: "warn",
        icon: "speedometer-outline",
        href: "/budgets",
      });
    }
  }
  if (dashboard.savingsRate != null && dashboard.savingsRate < 0) {
    insights.push({ id: "overspent", text: "You've spent more than you earned this month.", tone: "bad", icon: "trending-down", href: "/(tabs)/analytics" });
  }
  const top = dashboard.spendingByCategory[0];
  if (top && top.share >= 40) {
    insights.push({
      id: `top-${top.categoryId ?? "none"}`,
      text: `${top.categoryName} makes up ${top.share.toFixed(0)}% of your spending this month.`,
      tone: "brand",
      icon: "pie-chart-outline",
      href: "/(tabs)/analytics",
    });
  }
  if (dashboard.savingsRate != null && dashboard.savingsRate >= 20) {
    insights.push({
      id: "saving-well",
      text: `You kept ${dashboard.savingsRate.toFixed(0)}% of what you earned this month. Nicely done.`,
      tone: "good",
      icon: "leaf-outline",
      href: "/savings",
    });
  }
  return insights;
}

// Dismissals last for the session: the same sentence coming back on every
// pull-to-refresh would be nagging, but next launch it may matter again.
const dismissed = new Set<string>();

/** MASTER-v2 insight card: raised ground, toned icon circle, one sentence, one action. */
export function InsightBanner({ insights }: { insights: Insight[] }) {
  const theme = useTheme();
  const router = useRouter();
  const [, rerender] = useState(0);

  const visible = insights.filter((i) => !dismissed.has(i.id));
  if (visible.length === 0) return null;
  const current = visible[0]!;
  const { fg, bg } = toneColors(current.tone ?? "brand", theme);
  const position = insights.indexOf(current) + 1;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: theme.surfaceElevated, borderRadius: 22, paddingVertical: 14, paddingLeft: 16, paddingRight: 8 }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
        <Ionicons name={current.icon ?? "bulb-outline"} size={20} color={fg} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: theme.text, fontSize: 16, lineHeight: 21, fontWeight: "500" }}>{current.text}</Text>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: "500" }}>
            {position} of {insights.length} insights{current.href ? " · " : ""}
          </Text>
          {current.href ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(current.href!)} hitSlop={12}>
              <Text style={{ color: theme.brandText, fontSize: 13, fontWeight: "600" }}>Review</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss this insight"
        onPress={() => {
          dismissed.add(current.id);
          rerender((n) => n + 1);
        }}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <Ionicons name="close" size={20} color={theme.textMuted} />
      </Pressable>
    </View>
  );
}
