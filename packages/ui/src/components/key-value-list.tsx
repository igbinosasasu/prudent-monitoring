import type { ReactNode } from "react";

export function KeyValueList({
  rows,
}: {
  rows: readonly { label: string; value: ReactNode }[];
}) {
  return (
    <dl className="flex flex-col divide-y">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-baseline justify-between gap-6 py-3 first:pt-0 last:pb-0"
        >
          <dt className="text-body text-muted-foreground">{row.label}</dt>
          <dd className="text-right text-body tabular-nums">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
