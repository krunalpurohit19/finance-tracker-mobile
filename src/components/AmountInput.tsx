import { useState } from "react";
import { Platform, Text, TextInput, View } from "react-native";

import { fit, useTheme } from "../theme/tokens";

/**
 * What the server accepts: up to 14 integer digits and 4 decimals, one point,
 * no leading zeros. Typed text is replayed through this, so pasting "₹1,250.5"
 * gives "1250.5".
 */
export function sanitizeAmount(text: string): string {
  let value = "";
  for (const ch of text) {
    if (ch === ".") {
      if (!value.includes(".")) value = value === "" ? "0." : `${value}.`;
    } else if (ch >= "0" && ch <= "9") {
      const [whole = "", fraction] = value.split(".");
      if (fraction !== undefined) value = fraction.length >= 4 ? value : value + ch;
      else if (whole === "0") value = ch;
      else value = whole.length >= 14 ? value : value + ch;
    }
  }
  return value;
}

/**
 * The big amount. No in-app keypad: it opens the phone's own decimal keyboard
 * (v2 final). `value` is a plain decimal string.
 */
export function AmountInput({
  value,
  onChange,
  currency,
  caption,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  currency: string;
  /** "from ICICI Credit Card · Today" under the figure. */
  caption?: string;
  error?: string | undefined;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const symbol = currency === "INR" ? "₹" : currency;
  const [whole = "", fraction] = value.split(".");
  // Grouped for reading (en-IN: 1,25,000) while the field holds the plain number.
  const shown = whole === "" ? "0" : new Intl.NumberFormat("en-IN").format(Number(whole));

  return (
    <View style={{ alignItems: "center", paddingTop: 6, paddingBottom: 2, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", maxWidth: "100%" }}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          style={{ color: value === "" ? theme.textMuted : theme.text, fontSize: fit(52), lineHeight: fit(60), fontWeight: "700", letterSpacing: -1, fontVariant: ["tabular-nums"] }}
        >
          <Text style={{ color: theme.textMuted, fontSize: fit(31), fontWeight: "600" }}>{symbol}</Text>
          {shown}
          {fraction !== undefined ? `.${fraction}` : ""}
        </Text>
        {focused ? <View style={{ width: 3, height: 46, borderRadius: 2, marginLeft: 2, backgroundColor: theme.brandText }} /> : null}
        {/* The real field: invisible, on top, so a tap opens the phone's decimal keyboard. */}
        <TextInput
          accessibilityLabel={`Amount in ${currency}`}
          accessibilityHint={error}
          value={value}
          onChangeText={(t) => onChange(sanitizeAmount(t))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoFocus
          caretHidden
          style={[{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, opacity: 0.02, color: "transparent", fontSize: 1 }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]}
        />
      </View>
      {error ? (
        <Text style={{ color: theme.expense, fontSize: 13, fontWeight: "500" }}>{error}</Text>
      ) : caption ? (
        <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: "500" }}>{caption}</Text>
      ) : null}
    </View>
  );
}

if (__DEV__) {
  // The one check the input's rules leave behind.
  console.assert(sanitizeAmount("007") === "7", "leading zeros collapse");
  console.assert(sanitizeAmount(".5") === "0.5", "a leading point gets its zero");
  console.assert(sanitizeAmount("1.234567") === "1.2345", "four decimals at most");
  console.assert(sanitizeAmount("1..2") === "1.2", "one decimal point");
  console.assert(sanitizeAmount("₹1,250.5") === "1250.5", "symbols and separators drop");
  console.assert(sanitizeAmount("123456789012345") === "12345678901234", "fourteen integer digits");
}
