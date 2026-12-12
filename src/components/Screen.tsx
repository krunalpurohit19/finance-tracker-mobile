import type { ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TAB_BAR_SPACE } from "./TabBar";
import { gutter, type as typeScale, useTheme } from "../theme/tokens";

type IconName = keyof typeof Ionicons.glyphMap;

interface ScreenProps {
  children: ReactNode;
  /** Set false for screens that manage their own scrolling (e.g. a list). */
  scroll?: boolean;
  /** Pinned bottom content, typically used for primary call-to-action buttons. */
  footer?: ReactNode;
  /**
   * V2 chrome for screens whose native header is hidden: a large title, and
   * (unless `tab`) a round back button above it.
   */
  title?: string;
  /** Right of the title (e.g. a filter button), on tab screens. */
  titleAccessory?: ReactNode;
  /** The round accent "+" in the nav bar. */
  action?: { icon?: IconName; label: string; onPress: () => void };
  /** A tab screen: no back button, and room at the bottom for the floating tab bar. */
  tab?: boolean;
  refreshControl?: ScrollViewProps["refreshControl"];
}

/** MASTER-v2 §4: screen margin 20, 12 between blocks. */
export function Screen({ children, scroll = true, footer, title, titleAccessory, action, tab, refreshControl }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const chrome = title !== undefined;

  const head = chrome ? (
    <View style={{ gap: 8, marginBottom: 4 }}>
      {!tab ? <NavBar action={action} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Text accessibilityRole="header" style={[typeScale.largeTitle, { color: theme.text, flexShrink: 1 }]}>
          {title}
        </Text>
        {titleAccessory}
      </View>
    </View>
  ) : null;

  const padding = {
    paddingHorizontal: gutter,
    paddingTop: chrome ? insets.top + (tab ? 12 : 4) : 16,
    paddingBottom: tab ? TAB_BAR_SPACE + insets.bottom : 32,
    gap: 12,
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={padding}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {head}
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {head ? <View style={{ paddingHorizontal: gutter, paddingTop: padding.paddingTop }}>{head}</View> : null}
          {children}
        </View>
      )}
      {footer ? (
        <View style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>{footer}</View>
      ) : null}
    </View>
  );
}

/** Round back button, and an optional round accent action on the right. */
export function NavBar({ action }: { action?: ScreenProps["action"] }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <View style={{ height: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
      {action ? (
        <RoundButton icon={action.icon ?? "add"} label={action.label} onPress={action.onPress} color={theme.onBrand} background={theme.brand} />
      ) : null}
    </View>
  );
}

/** 44pt circle holding one icon (MASTER-v2 nav and header buttons). */
export function RoundButton({
  icon,
  label,
  onPress,
  color,
  background,
  size = 44,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  background?: string;
  size?: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: background ?? theme.surface,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={color ?? theme.text} />
    </Pressable>
  );
}
