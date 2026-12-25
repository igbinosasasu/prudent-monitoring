"use client";

import { useRender } from "@base-ui/react/use-render";
import type { ReactElement, ReactNode } from "react";
import { cn } from "../lib/utils";
import { Pagination, usePage } from "./pagination";

// On phones a row becomes a two-line item: the title and the figure on the first
// line, the detail columns on the second. Every column says where it goes.
type DataTableColumn<Row> = {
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
  // The row's link element, for example <Link href="..." />, so packages/ui stays
  // framework free. The table supplies the content and styles.
  getRowLink?: (row: Row) => ReactElement;
  /** Rows per page; without it every row shows. */
  pageSize?: number;
};

export function DataTable<Row>({
  caption,
  columns,
  rows: allRows,
  getRowKey,
  getRowLink,
  pageSize,
}: DataTableProps<Row>) {
  const paged = usePage(allRows, pageSize ?? Math.max(allRows.length, 1));
  const rows = paged.rows;
  const titleColumn = columns.find((column) => column.onPhone === "title");
  const figureColumn = columns.find((column) => column.onPhone === "figure");
  const detailColumns = columns.filter((column) => column.onPhone === "detail");

  function title(row: Row) {
    const content = titleColumn?.cell(row);
    const link = getRowLink?.(row);
    if (!link) return content;
    return <RowLink render={link}>{content}</RowLink>;
  }

  return (
    <div className="flex flex-col gap-4">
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
                className={cn(
                  "relative h-14 border-t",
                  getRowLink &&
                    "transition-colors duration-150 hover:bg-secondary",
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
                    {column === titleColumn ? title(row) : column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <ul aria-label={caption} className="divide-y md:hidden">
          {rows.map((row) => (
            <li
              key={getRowKey(row)}
              className={cn(
                "relative flex flex-col gap-1.5 px-5 py-4 text-body",
                getRowLink && "active:bg-secondary",
              )}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{title(row)}</span>
                <span className="tabular-nums">{figureColumn?.cell(row)}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
                {detailColumns.map((column) => (
                  <span key={column.key}>{column.cell(row)}</span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {pageSize !== undefined && (
        <Pagination
          page={paged.page}
          pageSize={pageSize}
          total={allRows.length}
          onPageChange={paged.setPage}
          label={caption}
        />
      )}
    </div>
  );
}

// The link sits in the title cell, so screen readers announce one link named
// after the row, and its ::after stretches over the whole row so any click
// lands on it. Other cells must stay non-interactive, or the overlay hides them.
function RowLink({
  render,
  children,
}: {
  render: ReactElement;
  children: ReactNode;
}) {
  return useRender({
    render,
    defaultTagName: "a",
    props: {
      children,
      className:
        "after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring",
    },
  });
}
