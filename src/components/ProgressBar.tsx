import { View } from "react-native";

import { useTheme } from "../theme/tokens";

/**
 * A track and a fill. Decorative: callers always print the value as text next
 * to it, so it is hidden from screen readers.
 */
export function ProgressBar({
  percent,
  color,
  height = 10,
  marker,
}: {
  percent: number;
  color?: string;
  height?: number;
  /** A pace marker ("▏today") at this percent of the track. */
  marker?: number;
}) {
  const theme = useTheme();
  // A non-zero value always shows a sliver; overshoot is clamped to the track.
  const width = percent <= 0 ? 0 : Math.max(2, Math.min(100, percent));
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ height, borderRadius: 999, backgroundColor: theme.fill }}
    >
      <View
        style={{
          height,
          borderRadius: 999,
          width: `${width}%`,
          backgroundColor: color ?? theme.brand,
        }}
      />
      {marker != null ? (
        <View
          style={{
            position: "absolute",
            left: `${Math.max(0, Math.min(100, marker))}%`,
            top: -3,
            width: 2,
            height: height + 6,
            borderRadius: 1,
            backgroundColor: theme.text,
            opacity: 0.75,
          }}
        />
      ) : null}
    </View>
  );
}
