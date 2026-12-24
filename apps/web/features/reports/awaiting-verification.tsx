"use client";

import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { formatDate } from "@prudent/ui/lib/format";
import Link from "next/link";
import { ReportStatus } from "./report-status";
import { useAwaitingVerification } from "./reports-queries";

/** Reports waiting on a verifier, oldest first. Shows nothing when none are. */
export function AwaitingVerification() {
  const awaiting = useAwaitingVerification();
  if (awaiting.isPending) {
    return <Skeleton className="h-32 w-full rounded-card" />;
  }
  if (awaiting.isError) {
    return (
      <Card>
        <p className="text-body text-muted-foreground">
          Reports awaiting verification could not be loaded. Refresh the page to
          try again.
        </p>
      </Card>
    );
  }
  if (awaiting.data.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-section-title">
        {awaiting.data.length === 1
          ? "1 report awaiting verification"
          : `${awaiting.data.length} reports awaiting verification`}
      </h2>
      <DataTable
        caption="Reports awaiting verification"
        rows={awaiting.data}
        getRowKey={(row) => row.reportId}
        getRowLink={(row) => (
          <Link
            href={`/prudent/transactions/${row.transaction.id}/reports/${row.reportId}`}
          />
        )}
        columns={[
          {
            key: "report",
            header: "Report",
            onPhone: "title",
            cell: (row) => (
              <span className="flex flex-col">
                <span>{row.title}</span>
                <span className="text-caption text-muted-foreground">
                  {row.transaction.reference} · {row.transaction.title}
                </span>
              </span>
            ),
          },
          {
            key: "author",
            header: "Written by",
            onPhone: "detail",
            cell: (row) => `${row.author}, version ${row.version}`,
          },
          {
            key: "visited",
            header: "Visited",
            onPhone: "detail",
            cell: (row) => formatDate(row.visitedOn),
          },
          {
            key: "status",
            header: "Status",
            onPhone: "figure",
            cell: (row) => <ReportStatus status={row.status} />,
          },
        ]}
      />
    </section>
  );
}
