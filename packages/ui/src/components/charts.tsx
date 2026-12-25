"use client";

import type { ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  Line,
  BarChart as RechartsBarChart,
  LineChart as RechartsLineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "./card";
import { Skeleton } from "./skeleton";

/**
 * The series colours, from the theme so each theme has its own steps. Status
 * colours are kept for status, so a series is never painted as a warning.
 */
const TONES = {
  first: "var(--chart-1)",
  second: "var(--chart-2)",
  plan: "var(--chart-plan)",
} as const;

export type ChartTone = keyof typeof TONES;

export interface ChartSeries<Row> {
  key: string;
  /** Said in the legend and the tooltip. */
  label: string;
  tone: ChartTone;
  /** Null leaves a gap, never a zero. */
  value: (row: Row) => number | null;
}

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 12 };

/**
 * One chart's card: the question it answers as its title, the drawing, a
 * legend in words when there is more than one series, and the same figures as
 * a table for anyone who cannot see the drawing. With nothing to draw it says
 * why instead.
 */
export function ChartCard({
  question,
  description,
  legend,
  reference,
  empty,
  table,
  children,
}: {
  question: string;
  description?: string;
  legend?: readonly { label: string; tone: ChartTone }[];
  /** What the dashed line in the chart stands for, said in the legend. */
  reference?: string;
  /** Why there is nothing to draw; the chart and table are left out. */
  empty?: string | null;
  table: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <h2 className="text-section-title">{question}</h2>
        {description && (
          <p className="text-body text-muted-foreground">{description}</p>
        )}
      </div>
      {empty ? (
        <p className="rounded-inner bg-secondary px-4 py-6 text-center text-body text-muted-foreground">
          {empty}
        </p>
      ) : (
        <>
          <div aria-hidden className="h-56 w-full sm:h-64">
            {children}
          </div>
          {((legend && legend.length > 1) || reference) && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
              {legend && legend.length > 1
                ? legend.map((item) => (
                    <li key={item.label} className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className="size-2.5 rounded-full"
                        style={{ background: TONES[item.tone] }}
                      />
                      {item.label}
                    </li>
                  ))
                : null}
              {reference && (
                <li className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="w-4 border-t-2 border-dashed border-foreground"
                  />
                  {reference}
                </li>
              )}
            </ul>
          )}
          <details className="group text-caption text-muted-foreground">
            <summary className="w-fit cursor-pointer rounded-inner py-1 hover:text-foreground">
              Show the figures as a table
            </summary>
            <div className="mt-2 overflow-x-auto text-body text-foreground">
              {table}
            </div>
          </details>
        </>
      )}
    </Card>
  );
}

/** A chart card while its figures load: title, description and the drawing. */
export function ChartSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-56 rounded-inner" />
        <Skeleton className="h-4 w-72 max-w-full rounded-inner" />
      </div>
      <Skeleton className="h-56 w-full rounded-inner sm:h-64" />
    </div>
  );
}

/** A plain table of the chart's figures: one row per category. */
export function ChartTable<Row>({
  caption,
  rows,
  category,
  columns,
}: {
  caption: string;
  rows: readonly Row[];
  category: { header: string; cell: (row: Row) => string };
  columns: readonly { header: string; cell: (row: Row) => string }[];
}) {
  return (
    <table className="w-full text-left">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b text-caption text-muted-foreground">
          <th scope="col" className="py-2 pr-4 font-normal">
            {category.header}
          </th>
          {columns.map((column) => (
            <th
              key={column.header}
              scope="col"
              className="py-2 pl-4 text-right font-normal"
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className="border-b last:border-0">
            <th scope="row" className="py-2 pr-4 font-normal">
              {category.cell(row)}
            </th>
            {columns.map((column) => (
              <td
                key={column.header}
                className="py-2 pl-4 text-right tabular-nums"
              >
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ChartTooltip({
  active,
  label,
  payload,
  format,
}: {
  active?: boolean;
  label?: string | number;
  payload?: readonly { name?: unknown; value?: unknown; color?: string }[];
  format: (value: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-field bg-card px-3 py-2 shadow-raised">
      <p className="text-caption text-muted-foreground">{label}</p>
      {payload.map((entry) =>
        typeof entry.value === "number" ? (
          <p
            key={String(entry.name)}
            className="flex items-center gap-1.5 text-label tabular-nums"
          >
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: entry.color }}
            />
            {String(entry.name)}: {format(entry.value)}
          </p>
        ) : null,
      )}
    </div>
  );
}

function chartData<Row>(
  rows: readonly Row[],
  category: (row: Row) => string,
  series: readonly ChartSeries<Row>[],
) {
  return rows.map((row) => ({
    category: category(row),
    ...Object.fromEntries(series.map((item) => [item.key, item.value(row)])),
  }));
}

/**
 * Bars per category, one bar per series. Across is for long names such as
 * investees, where the bars run left to right.
 */
export function BarChart<Row>({
  rows,
  category,
  series,
  format,
  formatAxis = format,
  across = false,
  reference,
}: {
  rows: readonly Row[];
  category: (row: Row) => string;
  series: readonly ChartSeries<Row>[];
  format: (value: number) => string;
  formatAxis?: (value: number) => string;
  across?: boolean;
  /** A dashed line at one value, such as cover of 1.00; the card names it. */
  reference?: number;
}) {
  // Every figure arrives in whole units (kobo, kilograms, hundredths), so a
  // tick between two whole numbers would never match a value.
  const valueAxis = {
    allowDecimals: false,
    tickLine: false,
    axisLine: false,
    tickFormatter: formatAxis,
    tick: AXIS_TICK,
  } as const;
  const categoryAxis = {
    dataKey: "category",
    tickLine: false,
    axisLine: false,
    tick: AXIS_TICK,
    interval: 0,
  } as const;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RechartsBarChart
        data={chartData(rows, category, series)}
        layout={across ? "vertical" : "horizontal"}
        margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        barGap={2}
      >
        <CartesianGrid
          vertical={across}
          horizontal={!across}
          stroke="var(--border)"
        />
        {across ? (
          <>
            <XAxis type="number" {...valueAxis} />
            <YAxis type="category" width={120} {...categoryAxis} />
          </>
        ) : (
          <>
            <XAxis type="category" tickMargin={8} {...categoryAxis} />
            <YAxis type="number" width={64} {...valueAxis} />
          </>
        )}
        <Tooltip
          cursor={{ fill: "var(--secondary)" }}
          content={({ active, label, payload }) => (
            <ChartTooltip
              active={active}
              label={label}
              payload={payload}
              format={format}
            />
          )}
        />
        {reference !== undefined && (
          <ReferenceLine
            {...(across ? { x: reference } : { y: reference })}
            stroke="var(--foreground)"
            strokeDasharray="4 4"
            ifOverflow="extendDomain"
          />
        )}
        {series.map((item) => (
          <Bar
            key={item.key}
            dataKey={item.key}
            name={item.label}
            fill={TONES[item.tone]}
            radius={across ? [0, 4, 4, 0] : [4, 4, 0, 0]}
            maxBarSize={40}
            isAnimationActive={false}
          />
        ))}
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}

/** Lines across dates, such as procured and sold at each visit. */
export function TimeChart<Row>({
  rows,
  category,
  series,
  format,
  formatAxis = format,
  reference,
}: {
  rows: readonly Row[];
  category: (row: Row) => string;
  series: readonly ChartSeries<Row>[];
  format: (value: number) => string;
  formatAxis?: (value: number) => string;
  /** A dashed line at one value, such as the plan; the card names it. */
  reference?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RechartsLineChart
        data={chartData(rows, category, series)}
        margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="category"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tick={AXIS_TICK}
          padding={{ left: 24, right: 24 }}
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={formatAxis}
          tick={AXIS_TICK}
        />
        <Tooltip
          cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
          content={({ active, label, payload }) => (
            <ChartTooltip
              active={active}
              label={label}
              payload={payload}
              format={format}
            />
          )}
        />
        {reference !== undefined && (
          <ReferenceLine
            y={reference}
            stroke="var(--foreground)"
            strokeDasharray="4 4"
            ifOverflow="extendDomain"
          />
        )}
        {series.map((item) => (
          <Line
            key={item.key}
            type="linear"
            dataKey={item.key}
            name={item.label}
            stroke={TONES[item.tone]}
            strokeWidth={2}
            dot={{ r: 4, fill: TONES[item.tone], stroke: "var(--card)" }}
            activeDot={{ r: 5, fill: TONES[item.tone], stroke: "var(--card)" }}
            isAnimationActive={false}
          />
        ))}
      </RechartsLineChart>
    </ResponsiveContainer>
  );
}
