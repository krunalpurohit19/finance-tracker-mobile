import type { ComponentProps } from "react";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, narrow, shadow, useTheme } from "../theme/tokens";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const ICONS: Record<string, [idle: keyof typeof Ionicons.glyphMap, active: keyof typeof Ionicons.glyphMap]> = {
  index: ["home-outline", "home"],
  transactions: ["list-outline", "list"],
  analytics: ["stats-chart-outline", "stats-chart"],
  more: ["grid-outline", "grid"],
};

/** Bar and Add-button height: 64, or 56 on narrow phones so four tabs keep room. */
const BAR = narrow ? 56 : 64;
/** Height the floating bar takes from the bottom: tab screens pad their scroll by this. */
export const TAB_BAR_SPACE = BAR + 12 + 24;

/**
 * MASTER-v2 floating tab bar: a 64pt capsule (56 on narrow phones) on the screen margin, 12pt
 * above the home indicator, with the Add button as a separate 64pt accent
 * circle to its right. The route named `addRoute` is not drawn as a tab.
 */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  onAdd,
  addRoute = "add",
}: TabBarProps & { onAdd: () => void; addRoute?: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 8) + 12;

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: gutter, right: gutter, bottom, flexDirection: "row", gap: narrow ? 8 : 12 }}>
      <View
        accessibilityRole="tablist"
        style={{
          flex: 1,
          height: BAR,
          flexDirection: "row",
          padding: narrow ? 4 : 6,
          borderRadius: 999,
          backgroundColor: theme.surface,
          ...shadow.float,
          shadowOpacity: theme.scheme === "dark" ? 0.5 : 0.12,
        }}
      >
        {state.routes.map((route, index) => {
          if (route.name === addRoute) return null;
          const focused = state.index === index;
          const label = descriptors[route.key]?.options.title ?? route.name;
          const icons = ICONS[route.name] ?? ["ellipse-outline", "ellipse"];
          const color = focused ? theme.brandText : theme.textMuted;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => {
                const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{
                flex: 1,
                borderRadius: 999,
                alignItems: "center",
                justifyContent: "center",
                gap: 1,
                backgroundColor: focused ? theme.brandSoft : "transparent",
              }}
            >
              <Ionicons name={focused ? icons[1] : icons[0]} size={20} color={color} />
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color, fontSize: 11, fontWeight: "600" }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a transaction"
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onAdd();
        }}
        style={({ pressed }) => ({
          width: BAR,
          height: BAR,
          borderRadius: BAR / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.fab,
          opacity: pressed ? 0.85 : 1,
          ...shadow.float,
        })}
      >
        <Ionicons name="add" size={30} color={theme.onFab} />
      </Pressable>
    </View>
  );
}
