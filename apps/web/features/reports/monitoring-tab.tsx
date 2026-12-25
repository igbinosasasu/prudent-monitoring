"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { TableSkeleton } from "@prudent/ui/components/skeleton";
import { formatDate, formatTonnes } from "@prudent/ui/lib/format";
import { Plus } from "lucide-react";
import Link from "next/link";
import type { Portal } from "@/features/session/portals";
import { ReportStatus } from "./report-status";
import { useTransactionReports } from "./reports-queries";

/** Reports on a transaction, newest visit first. */
export function MonitoringTab({
  portal,
  transactionId,
  completed,
}: {
  portal: Portal;
  transactionId: string;
  /** A completed transaction takes no new reports. */
  completed: boolean;
}) {
  const reports = useTransactionReports(transactionId);
  const newReport =
    portal === "prudent" && !completed ? (
      <Button
        render={
          <Link href={`/prudent/transactions/${transactionId}/reports/new`} />
        }
      >
        <Plus aria-hidden className="size-4" />
        Write a report
      </Button>
    ) : null;

  if (reports.isPending) {
    return <TableSkeleton rows={3} columns={4} />;
  }
  if (reports.isError) {
    return (
      <Card>
        <ErrorState
          title="Reports could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => reports.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  if (reports.data.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No reports yet"
          description={
            portal === "prudent"
              ? "Each site visit becomes a report: findings, volumes, milestones and evidence. Figures change once a report is published."
              : "Reports appear here once Prudent publishes them."
          }
          action={newReport}
        />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {newReport && <div className="flex justify-end">{newReport}</div>}
      <DataTable
        caption="Monitoring reports"
        rows={reports.data}
        getRowKey={(row) => row.id}
        getRowLink={(row) => (
          <Link
            href={`/${portal}/transactions/${transactionId}/reports/${row.id}`}
          />
        )}
        columns={[
          {
            key: "title",
            header: "Report",
            onPhone: "title",
            cell: (row) => (
              <span className="flex flex-col">
                <span>{row.title}</span>
                <span className="text-caption text-muted-foreground">
                  Version {row.latest.version} by {row.latest.author}
                </span>
              </span>
            ),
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
            onPhone: "detail",
            cell: (row) => (
              <span className="flex flex-wrap gap-2">
                <ReportStatus status={row.latest.status} />
                {row.current && <Badge variant="outline">Current</Badge>}
              </span>
            ),
          },
          {
            key: "procured",
            header: "Procured",
            align: "end",
            onPhone: "figure",
            cell: (row) => formatTonnes(row.latest.procuredVolumeKg),
          },
        ]}
      />
    </div>
  );
}
