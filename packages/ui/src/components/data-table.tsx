"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "../lib/utils";

// On phones a row becomes a two-line item: the title and the figure on the first
// line, the detail columns on the second. Every column says where it goes.
export type DataTableColumn<Row> = {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  align?: "start" | "end";
  onPhone: "title" | "figure" | "detail";
};

type DataTableProps<Row> = {
  caption: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  onRowSelect?: (row: Row) => void;
};

export function DataTable<Row>({
  caption,
  columns,
  rows,
  getRowKey,
  onRowSelect,
}: DataTableProps<Row>) {
  const titleColumn = columns.find((column) => column.onPhone === "title");
  const figureColumn = columns.find((column) => column.onPhone === "figure");
  const detailColumns = columns.filter((column) => column.onPhone === "detail");

  function selectOnKey(event: KeyboardEvent, row: Row) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowSelect?.(row);
    }
  }

  return (
    <div className="overflow-hidden rounded-card bg-card shadow-card">
      <table className="hidden w-full text-body md:table">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-label text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "h-12 px-4 font-medium first:pl-6 last:pr-6",
                  column.align === "end" ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={getRowKey(row)}
              tabIndex={onRowSelect ? 0 : undefined}
              onClick={onRowSelect ? () => onRowSelect(row) : undefined}
              onKeyDown={
                onRowSelect ? (event) => selectOnKey(event, row) : undefined
              }
              className={cn(
                "h-14 border-t",
                onRowSelect &&
                  "cursor-pointer transition-colors duration-150 hover:bg-secondary focus-visible:-outline-offset-2",
              )}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    "px-4 first:pl-6 last:pr-6",
                    column.align === "end" && "text-right tabular-nums",
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label={caption} className="divide-y md:hidden">
        {rows.map((row) => {
          const content = (
            <>
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{titleColumn?.cell(row)}</span>
                <span className="tabular-nums">{figureColumn?.cell(row)}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
                {detailColumns.map((column) => (
                  <span key={column.key}>{column.cell(row)}</span>
                ))}
              </span>
            </>
          );
          return (
            <li key={getRowKey(row)}>
              {onRowSelect ? (
                <button
                  type="button"
                  onClick={() => onRowSelect(row)}
                  className="flex w-full flex-col gap-1.5 px-5 py-4 text-left text-body focus-visible:-outline-offset-2 active:bg-secondary"
                >
                  {content}
                </button>
              ) : (
                <div className="flex flex-col gap-1.5 px-5 py-4 text-body">
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
