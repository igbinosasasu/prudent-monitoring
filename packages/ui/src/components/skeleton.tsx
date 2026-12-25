import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-full bg-secondary", className)}
      {...props}
    />
  );
}

/** A table card: a header row and body rows, or stacked items on phones. */
export function TableSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-card bg-card shadow-card"
    >
      <div className="hidden h-12 items-center gap-6 px-6 md:flex">
        {Array.from({ length: columns }, (_, column) => (
          <Skeleton
            key={column}
            className={cn("h-3 rounded-inner", column === 0 ? "w-40" : "w-20")}
          />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="flex flex-col gap-2 border-t px-5 py-4 md:h-14 md:flex-row md:items-center md:gap-6 md:px-6 md:py-0"
        >
          <Skeleton className="h-4 w-48 rounded-inner" />
          {Array.from({ length: columns - 1 }, (_, column) => (
            <Skeleton
              key={column}
              className="hidden h-4 w-20 rounded-inner md:block"
            />
          ))}
          <Skeleton className="h-3 w-32 rounded-inner md:hidden" />
        </div>
      ))}
    </div>
  );
}

/** The figures strip: a label, a figure and a line of context per stat. */
export function StatStripSkeleton({ stats = 4 }: { stats?: number }) {
  return (
    <div
      aria-busy="true"
      className="grid grid-cols-2 gap-y-5 rounded-card bg-card px-1 py-5 shadow-card sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:py-6"
    >
      {Array.from({ length: stats }, (_, stat) => (
        <div key={stat} className="flex flex-col gap-2 px-4 sm:px-5">
          <Skeleton className="h-3 w-20 rounded-inner" />
          <Skeleton className="h-7 w-28 rounded-inner" />
          <Skeleton className="h-3 w-32 max-w-full rounded-inner" />
        </div>
      ))}
    </div>
  );
}

/** A card with a title and label-value rows, as KeyValueList lays them out. */
export function DetailsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      className="flex flex-col gap-5 rounded-card bg-card p-5 shadow-card sm:p-6"
    >
      <Skeleton className="h-6 w-40 rounded-inner" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex justify-between gap-6">
            <Skeleton className="h-4 w-32 rounded-inner" />
            <Skeleton className="h-4 w-24 rounded-inner" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A page title and its one-line description. */
export function HeaderSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <Skeleton className="h-9 w-64 max-w-full rounded-inner" />
      <Skeleton className="h-4 w-96 max-w-full rounded-inner" />
    </div>
  );
}
