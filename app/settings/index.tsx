import { Pressable, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { toggleHideAmounts, useHideAmounts } from "../../src/components/Amount";
import { GroupLabel, ListCard } from "../../src/components/Card";
import { EmptyState } from "../../src/components/EmptyState";
import { IconTile } from "../../src/components/IconTile";
import { Screen } from "../../src/components/Screen";
import { ScreenSkeleton } from "../../src/components/Skeleton";
import { useSettings } from "../../src/features/settings/queries";
import { type as typeScale, useTheme } from "../../src/theme/tokens";

interface Row {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  href?: Href;
  /** A toggle in place of navigation. */
  onToggle?: () => void;
  checked?: boolean;
  /** Rendered in the expense colour with its own icon tile, never colour alone. */
  destructive?: boolean;
}

const THEME_LABEL: Record<string, string> = { SYSTEM: "System", LIGHT: "Light", DARK: "Dark" };

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const hidden = useHideAmounts();
  const { data, isPending, isError, error, refetch } = useSettings();

  if (isPending) {
    return (
      <Screen title="Settings" scroll={false}>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title="Settings">
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn't load your settings"
          body={error instanceof Error ? error.message : "Something went wrong."}
          actionLabel="Try again"
          onAction={() => void refetch()}
        />
      </Screen>
    );
  }

  const name = data.profile.name?.trim() || data.profile.email;
  const initials = name.split(/[\s@]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const since = new Date(data.profile.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Preferences",
      rows: [
        {
          icon: "color-palette-outline",
          label: "Appearance",
          value: THEME_LABEL[data.preferences.theme] ?? data.preferences.theme,
          href: "/settings/preferences",
        },
        {
          icon: hidden ? "eye-off-outline" : "eye-outline",
          label: "Hide amounts on open",
          value: hidden ? "On" : "Off",
          onToggle: toggleHideAmounts,
          checked: hidden,
        },
        { icon: "calendar-outline", label: "Date format", value: data.preferences.dateFormat, href: "/settings/preferences" },
        { icon: "cash-outline", label: "Base currency", value: data.preferences.baseCurrency, href: "/settings/currency" },
      ],
    },
    {
      title: "Manage",
      rows: [
        { icon: "wallet-outline", label: "Accounts", value: String(data.counts.accounts), href: "/accounts" },
        { icon: "pricetag-outline", label: "Categories", value: String(data.counts.categories), href: "/categories" },
        { icon: "repeat-outline", label: "Recurring rules", value: String(data.counts.recurring), href: "/recurring" },
      ],
    },
    {
      title: "Data & privacy",
      rows: [
        {
          icon: "download-outline",
          label: "Export & import",
          value: `${data.counts.transactions} ${data.counts.transactions === 1 ? "transaction" : "transactions"}`,
          href: "/settings/data",
        },
        { icon: "trash-outline", label: "Delete account", href: "/settings/danger", destructive: true },
      ],
    },
  ];

  return (
    <Screen title="Settings">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}. Profile, member since ${since}.`}
        onPress={() => router.push("/settings/profile")}
        style={({ pressed }) => [theme.card, { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 18, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: theme.brand }}>
          <Text style={{ color: theme.onBrand, fontWeight: "700", fontSize: 15 }}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typeScale.sub, { color: theme.text }]}>{name}</Text>
          <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted }]}>Profile · member since {since}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
      </Pressable>

      {groups.map((group) => (
        <View key={group.title} style={{ gap: 8 }}>
          <GroupLabel>{group.title}</GroupLabel>
          <ListCard>
            {group.rows.map((row) => (
              <Pressable
                key={row.label}
                accessibilityRole={row.onToggle ? "switch" : "button"}
                accessibilityState={row.onToggle ? { checked: row.checked } : undefined}
                accessibilityLabel={row.onToggle ? row.label : row.value ? `${row.label}, ${row.value}` : row.label}
                onPress={row.onToggle ?? (() => router.push(row.href!))}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 54, opacity: pressed ? 0.7 : 1 })}
              >
                <IconTile
                  icon={row.icon}
                  size={32}
                  color={row.destructive ? theme.expense : theme.text}
                  background={row.destructive ? theme.expenseSoft : theme.fill}
                />
                <Text style={[typeScale.sub, { flex: 1, color: row.destructive ? theme.expense : theme.text }]}>{row.label}</Text>
                {row.value ? (
                  <Text numberOfLines={1} style={[typeScale.footnote, { color: theme.textMuted, fontVariant: ["tabular-nums"] }]}>
                    {row.value}
                  </Text>
                ) : null}
                <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
              </Pressable>
            ))}
          </ListCard>
        </View>
      ))}

      <Text style={[typeScale.footnote, { color: theme.textMuted, textAlign: "center" }]}>Signed in as {data.profile.email}</Text>
    </Screen>
  );
}
