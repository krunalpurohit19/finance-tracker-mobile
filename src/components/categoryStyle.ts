import type { Ionicons } from "@expo/vector-icons";

import type { Theme } from "../theme/tokens";

type IconName = keyof typeof Ionicons.glyphMap;

/** Default categories (AuthService) by name; anything custom falls back to a tag. */
const ICONS: Record<string, IconName> = {
  "food & dining": "restaurant",
  food: "restaurant",
  groceries: "basket",
  transport: "car",
  housing: "home",
  rent: "home",
  utilities: "flash",
  bills: "flash",
  entertainment: "film",
  shopping: "bag-handle",
  health: "heart",
  education: "school",
  personal: "person",
  salary: "briefcase",
  freelance: "laptop",
  investments: "trending-up",
  gifts: "gift",
  other: "ellipsis-horizontal",
};

/**
 * A category's icon and tint (MASTER-v2: 44pt rounded square, the category's
 * colour at ~15% behind it). The colour is stable per name, from the first
 * five chart colours; the sixth is kept for "Others".
 */
export function categoryStyle(name: string | null | undefined, theme: Theme) {
  const key = (name ?? "").trim().toLowerCase();
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const color = key ? theme.category[h % 5]! : theme.category[5]!;
  return { icon: ICONS[key] ?? ("pricetag" as IconName), color, background: tint(color) };
}

/** A hex colour at 15% alpha. */
export function tint(hex: string, alpha = 0.15): string {
  const a = Math.round(alpha * 255).toString(16).padStart(2, "0");
  return hex.startsWith("#") && hex.length === 7 ? `${hex}${a}` : hex;
}
