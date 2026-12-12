import type { ReactNode } from "react";
import { Text, View, type ViewStyle } from "react-native";

import { type as typeScale, useTheme } from "../theme/tokens";

interface CardProps {
  children: ReactNode;
  title?: string;
  /** Small quiet caption above the title, e.g. "This month". */
  eyebrow?: string;
  style?: ViewStyle;
}

/** MASTER-v2: surface, radius 22, padding 20, no border, no shadow. */
export function Card({ children, title, eyebrow, style }: CardProps) {
  const theme = useTheme();

  return (
    <View style={[theme.card, { paddingVertical: 18, paddingHorizontal: 20, gap: 10 }, style]}>
      {eyebrow ? <Text style={[typeScale.footnote, { color: theme.textMuted }]}>{eyebrow}</Text> : null}
      {title ? <Text style={[typeScale.title, { color: theme.text }]}>{title}</Text> : null}
      {children}
    </View>
  );
}

/** A section heading above a group of cards. */
export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 6, paddingHorizontal: 2 }}>
      <Text accessibilityRole="header" style={[typeScale.title, { color: theme.text }]}>
        {children}
      </Text>
      {action}
    </View>
  );
}

/** Uppercase overline above a list group ("ASSETS · 3"). */
export function GroupLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text accessibilityRole="header" style={[typeScale.label, { color: theme.textMuted, paddingTop: 8, paddingHorizontal: 4 }]}>
      {children}
    </Text>
  );
}

/** A card of rows separated by hairlines (MASTER-v2 list). */
export function ListCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={[theme.card, { paddingHorizontal: 20, paddingVertical: 2 }, style]}>
      {items.map((child, i) => (
        <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: theme.border } : null}>
          {child}
        </View>
      ))}
    </View>
  );
}
