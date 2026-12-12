import { Dimensions, useColorScheme, type TextStyle, type ViewStyle } from "react-native";
import { useSettings } from "../features/settings/queries";

/**
 * Design tokens: v2 "Quiet Finance" (approved 2026-12-12), with v2.1's
 * Insights, Budgets and Settings screens. This file is the source of truth.
 *
 * Quiet neutral surfaces, one loud accent (indigo) for the hero, the primary
 * action and the active tab. Cards have no border and, in light mode, no shadow:
 * tone alone separates them. Only the floating tab bar and Add button float.
 */

// ── Screen-size adaptation ──────────────────────────────────────────────────
// ponytail: width is read once at launch, which holds for this portrait-only app.
// Android split-screen or a Display-size change while the app runs keeps the old
// value until restart; move to useWindowDimensions if that ever matters.
const screenWidth = Dimensions.get("window").width;
/** Under 380dp wide: iPhone SE/mini, compact Androids, or a larger Android "Display size". */
export const narrow = screenWidth < 380;
/** Scales a large size for the screen: 1× at 390dp and up, down to 0.82× at 320dp. */
export const fit = (n: number) => Math.round(n * Math.min(1, Math.max(0.82, screenWidth / 390)));
/** Screen margin: 20, or 16 on narrow phones. */
export const gutter = narrow ? 16 : 20;

export const shadow = {
  float: { shadowColor: "#0B0B0F", shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
} as const satisfies Record<string, ViewStyle>;

export const palette = {
  /** Accent fill: hero card, primary button, Add button. White text on it is 6.3:1. */
  accent: "#4F46E5",
  white: "#FFFFFF",
  /** Category colours by rank; the last one is "Others". Max 6 (MASTER-v2 §2). */
  category: {
    light: ["#4F46E5", "#0A7A4B", "#B26A00", "#C2412D", "#0369A1", "#5C5C6B"],
    dark: ["#A5A6FF", "#3DDC97", "#F5B83D", "#FF7A6B", "#5CC8FF", "#9A9AA8"],
  },
} as const;

export interface Theme {
  scheme: "light" | "dark";
  background: string;
  surface: string;
  /** "raised": inputs, segmented tracks, inner tiles. */
  surfaceElevated: string;
  /** List dividers only. */
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  /** Accent fill (hero, primary button, Add). Never text on the page ground. */
  brand: string;
  onBrand: string;
  /** Accent as text or a line on the page ground: links, selected chips, active tab. */
  brandText: string;
  /** Delete / irreversible actions. Not for expense amounts. */
  destructive: string;
  income: string;
  expense: string;
  warning: string;
  chartIncome: string;
  chartExpense: string;
  /** Tracks, segmented-control ground, icon tiles ("raised"). */
  fill: string;
  brandSoft: string;
  incomeSoft: string;
  expenseSoft: string;
  warningSoft: string;
  /** The floating Add button. */
  fab: string;
  onFab: string;
  /** Rank-ordered chart colours; the last one is "Others". */
  category: readonly string[];
  /** Spread onto a card: surface, radius 22, no border, no shadow. */
  card: ViewStyle;
}

const lightTheme: Theme = {
  scheme: "light",
  background: "#F4F4F6",
  surface: "#FFFFFF",
  surfaceElevated: "#EDEDF1",
  border: "#E4E4EA",
  text: "#0B0B0F",
  textMuted: "#5C5C6B",
  textSubtle: "#5C5C6B",
  brand: palette.accent,
  onBrand: palette.white,
  brandText: "#4338CA",
  destructive: "#B4371F",
  income: "#0A7A4B",
  expense: "#B4371F",
  warning: "#955405",
  chartIncome: "#0A7A4B",
  chartExpense: "#B4371F",
  fill: "#EDEDF1",
  brandSoft: "rgba(79,70,229,0.10)",
  incomeSoft: "rgba(10,122,75,0.10)",
  expenseSoft: "rgba(180,55,31,0.10)",
  warningSoft: "rgba(149,84,5,0.12)",
  fab: palette.accent,
  onFab: palette.white,
  category: palette.category.light,
  card: { backgroundColor: "#FFFFFF", borderRadius: 22 },
};

const darkTheme: Theme = {
  scheme: "dark",
  background: "#0B0B0F",
  surface: "#16161D",
  surfaceElevated: "#1F1F28",
  border: "rgba(255,255,255,0.07)",
  text: "#F5F5F7",
  textMuted: "#9A9AA8",
  textSubtle: "#9A9AA8",
  brand: palette.accent,
  onBrand: palette.white,
  brandText: "#A5A6FF",
  destructive: "#FF7A6B",
  income: "#3DDC97",
  expense: "#FF7A6B",
  warning: "#F5B83D",
  chartIncome: "#3DDC97",
  chartExpense: "#FF7A6B",
  fill: "#1F1F28",
  brandSoft: "rgba(165,166,255,0.14)",
  incomeSoft: "rgba(61,220,151,0.14)",
  expenseSoft: "rgba(255,122,107,0.14)",
  warningSoft: "rgba(245,184,61,0.14)",
  fab: palette.accent,
  onFab: palette.white,
  category: palette.category.dark,
  card: { backgroundColor: "#16161D", borderRadius: 22 },
};

/** MASTER-v2 §4: hero 28 · card 22 · inner tile/input 14 · chip/button pill. */
export const radius = { sm: 14, md: 22, lg: 28, full: 999 } as const;
/** 4/8 grid. Screen margin 20, card padding 20, block gap 12, section gap 28. */
export const space = {
  1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32,
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32, "2xl": 48, "3xl": 64,
} as const;

/** Platform system font (SF Pro / Roboto): weight alone picks the face. */
export const font = {} as const;

const tabular: TextStyle["fontVariant"] = ["tabular-nums"];
/** MASTER-v2 §3 type scale. Every figure uses tabular numerals. */
export const type = {
  hero: { fontSize: fit(44), lineHeight: fit(48), fontWeight: "700", letterSpacing: -0.9, fontVariant: tabular },
  largeTitle: { fontSize: fit(32), lineHeight: fit(38), fontWeight: "700", letterSpacing: -0.3 },
  figure: { fontSize: fit(22), lineHeight: fit(28), fontWeight: "700", letterSpacing: -0.2, fontVariant: tabular },
  title: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: tabular },
  body: { fontSize: 17, lineHeight: 24 },
  sub: { fontSize: 16, lineHeight: 22, fontWeight: "500" },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  label: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.7, textTransform: "uppercase" },
} as const satisfies Record<string, TextStyle>;

export function useTheme(): Theme {
  const scheme = useColorScheme();
  const { data: settings } = useSettings();
  
  const pref = settings?.preferences?.theme || "SYSTEM";
  
  if (pref === "LIGHT") return lightTheme;
  if (pref === "DARK") return darkTheme;
  return scheme === "dark" ? darkTheme : lightTheme;
}

export { lightTheme, darkTheme };
