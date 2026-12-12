import { useState } from "react";
import { Platform, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

/**
 * MASTER-v2 pace chart: this month's cumulative spending (solid, with area)
 * against last month (dashed) and the budget (dotted), x-axis 1…end of month,
 * zero baseline. Callers print the summary sentence above it; the chart itself
 * is described by `label` for screen readers.
 */
export function PaceChart({
  thisMonth,
  lastMonth,
  daysInMonth,
  budget,
  budgetLabel,
  monthShort,
  ink,
  line,
  height = 58,
  label,
}: {
  thisMonth: number[];
  lastMonth: number[];
  daysInMonth: number;
  budget?: number | null;
  budgetLabel?: string;
  /** "Dec", for axis labels. */
  monthShort: string;
  /** Axis, labels and comparison lines. */
  ink: string;
  /** This month's line, area and end dot. */
  line: string;
  height?: number;
  label: string;
}) {
  const [width, setWidth] = useState(0);
  // SVG text on web falls back to a serif face; native SVG uses the system font.
  const fontFamily = Platform.OS === "web" ? "system-ui, -apple-system, sans-serif" : undefined;
  const h = height;
  const max = Math.max(...thisMonth, ...lastMonth, budget ?? 0, 1) * 1.1;
  const X = (i: number) => (i / Math.max(daysInMonth - 1, 1)) * width;
  const Y = (v: number) => h - (v / max) * h;
  const path = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  const last = thisMonth.length - 1;
  const ticks = [0, 7, 14, 21, daysInMonth - 1];

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: h + 20 }}
    >
      {width > 0 ? (
        <Svg width={width} height={h + 20} style={{ overflow: "visible" }}>
          {budget ? (
            <>
              <Line x1={0} x2={width} y1={Y(budget)} y2={Y(budget)} stroke={ink} strokeOpacity={0.55} strokeDasharray="2 4" />
              {budgetLabel ? (
                <SvgText fontFamily={fontFamily} x={width} y={Y(budget) - 6} textAnchor="end" fontSize={11} fontWeight="600" fill={ink}>
                  {budgetLabel}
                </SvgText>
              ) : null}
            </>
          ) : null}
          {lastMonth.length > 1 ? (
            <Path d={path(lastMonth.slice(0, daysInMonth))} fill="none" stroke={ink} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="5 5" />
          ) : null}
          {last >= 0 ? (
            <>
              <Path d={`${path(thisMonth)} L${X(last)} ${h} L0 ${h}Z`} fill={line} fillOpacity={0.15} />
              <Path d={path(thisMonth)} fill="none" stroke={line} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              <Circle cx={X(last)} cy={Y(thisMonth[last]!)} r={5} fill={line} />
            </>
          ) : null}
          <Line x1={0} x2={width} y1={h} y2={h} stroke={ink} strokeOpacity={0.3} />
          {ticks.map((d, i) => (
            <SvgText
              fontFamily={fontFamily}
              key={d}
              x={X(d)}
              y={h + 16}
              fontSize={11}
              fill={ink}
              fillOpacity={0.8}
              textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
            >
              {i === 0 || i === ticks.length - 1 ? `${d + 1} ${monthShort}` : String(d + 1)}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}
