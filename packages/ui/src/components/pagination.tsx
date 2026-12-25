"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/utils";

/** The page numbers to show: always the first and last, the current and its neighbours. */
function pageList(page: number, pageCount: number): (number | "gap")[] {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((number) => number >= 1 && number <= pageCount)
    .sort((a, b) => a - b);
  return sorted.flatMap((number, index) => {
    const previous = sorted[index - 1];
    return previous !== undefined && number - previous > 1
      ? (["gap", number] as const)
      : [number];
  });
}

const STEP =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-3 text-label tabular-nums transition-colors duration-150 hover:not-disabled:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:h-11 pointer-coarse:min-w-11";

/** Pages of a list, with what is shown out of how many. Hidden for one page. */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  label,
}: {
  /** 1-based. */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** What the list holds, for screen readers: "Transactions". */
  label: string;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (pageCount <= 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <nav
      aria-label={`${label} pages`}
      className="flex flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <p className="text-caption text-muted-foreground">
        {first} to {last} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={STEP}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden className="size-4" />
          <span className="sr-only sm:not-sr-only">Previous</span>
        </button>
        {pageList(page, pageCount).map((entry, index) =>
          entry === "gap" ? (
            <span
              key={`gap-${index}`}
              aria-hidden
              className="px-1 text-muted-foreground"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              aria-current={entry === page ? "page" : undefined}
              aria-label={`Page ${entry}`}
              className={cn(
                STEP,
                entry === page &&
                  "bg-brand-muted text-brand hover:not-disabled:bg-brand-muted",
              )}
              onClick={() => onPageChange(entry)}
            >
              {entry}
            </button>
          ),
        )}
        <button
          type="button"
          className={STEP}
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          <span className="sr-only sm:not-sr-only">Next</span>
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
    </nav>
  );
}

/** A page of rows held in memory, for lists that arrive in full. */
export function usePage<Row>(rows: readonly Row[], pageSize: number) {
  const [requested, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  // A list that shrinks, for example after a filter, never strands the reader.
  const page = Math.min(requested, pageCount);
  return {
    page,
    setPage,
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
  };
}
