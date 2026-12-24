"use client";

import { useEffect, useRef, useState } from "react";

// One brand line on faint horizontal gridlines, with no fill. The caller
// gives a table of the same figures as the text alternative, so the drawing
// itself is hidden from screen readers.

const HEIGHT = 240;
// Drawn at the container's real width, so labels stay at caption size on a
// phone and on a wide screen; this is only the width before it is measured.
const FIRST_WIDTH = 720;
const PAD = { top: 12, right: 12, bottom: 28, left: 64 };
const GRIDLINES = 4;

interface LinePoint {
  /** Shown under the axis for the first, middle and last points. */
  label: string;
  value: number;
}

/** Round gridline steps: 1, 2 or 5 times a power of ten. */
function niceStep(range: number): number {
  const raw = range / GRIDLINES;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((multiple) => multiple * power >= raw) ?? 10;
  return step * power;
}

export function LineChart({
  points,
  formatValue,
}: {
  points: readonly LinePoint[];
  formatValue: (value: number) => string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FIRST_WIDTH);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(entry.contentRect.width, 240));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = niceStep(high - low || Math.abs(high) || 1);
  const bottom = Math.floor(low / step) * step;
  const top = Math.max(Math.ceil(high / step) * step, bottom + step);
  const ticks = Array.from(
    { length: Math.round((top - bottom) / step) + 1 },
    (_, index) => bottom + index * step,
  );
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) =>
    PAD.left +
    (points.length > 1
      ? (index / (points.length - 1)) * plotWidth
      : plotWidth / 2);
  const y = (value: number) =>
    PAD.top + plotHeight - ((value - bottom) / (top - bottom)) * plotHeight;
  const path = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${x(index)},${y(point.value)}`,
    )
    .join(" ");
  const labelled = [
    ...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]),
  ];
  const last = points.at(-1);

  return (
    <div ref={frame} className="w-full">
      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        className="block max-w-full"
        aria-hidden
        focusable="false"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground text-caption tabular-nums"
            >
              {formatValue(tick)}
            </text>
          </g>
        ))}
        {labelled.map((index) => (
          <text
            key={index}
            x={x(index)}
            y={HEIGHT - 8}
            textAnchor={
              index === 0
                ? "start"
                : index === points.length - 1
                  ? "end"
                  : "middle"
            }
            className="fill-muted-foreground text-caption"
          >
            {points[index]?.label}
          </text>
        ))}
        <path
          d={path}
          fill="none"
          className="stroke-brand"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last && (
          <circle
            cx={x(points.length - 1)}
            cy={y(last.value)}
            r={3.5}
            className="fill-brand"
          />
        )}
      </svg>
    </div>
  );
}
