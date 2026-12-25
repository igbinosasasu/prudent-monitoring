"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface ChartPoint {
  /** Shown on the axis and in the tooltip. */
  label: string;
  value: number;
}

// Colours come from the theme's CSS variables, so the chart follows light and
// dark without its own palette. The drawing is hidden from screen readers;
// the caller shows the same figures in a table.
function ChartTooltip({
  active,
  label,
  payload,
  formatValue,
}: {
  active?: boolean;
  label?: string | number;
  payload?: readonly { value?: unknown }[];
  formatValue: (value: number) => string;
}) {
  const value = payload?.[0]?.value;
  if (!active || typeof value !== "number") return null;
  return (
    <div className="rounded-field bg-card px-3 py-2 shadow-raised">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="text-label tabular-nums">{formatValue(value)}</p>
    </div>
  );
}

/** One brand line on faint gridlines, with a tooltip for each point. */
export function PriceChart({
  points,
  formatValue,
  formatAxis = formatValue,
}: {
  points: readonly ChartPoint[];
  formatValue: (value: number) => string;
  formatAxis?: (value: number) => string;
}) {
  return (
    <div aria-hidden className="h-64 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={[...points]}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="0"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            minTickGap={48}
            tickMargin={10}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            domain={["auto", "auto"]}
            tickFormatter={formatAxis}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <Tooltip
            cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
            content={({ active, label, payload }) => (
              <ChartTooltip
                active={active}
                label={label}
                payload={payload}
                formatValue={formatValue}
              />
            )}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--brand)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: "var(--brand)", stroke: "var(--card)" }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
