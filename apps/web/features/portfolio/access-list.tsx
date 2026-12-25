"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { TableSkeleton } from "@prudent/ui/components/skeleton";
import { formatDate } from "@prudent/ui/lib/format";
import Link from "next/link";
import { useAccess } from "./portfolio-queries";

/** Which investors can see the investee's records, and on what grounds. */
export function AccessList() {
  const access = useAccess();
  if (access.isPending) {
    return <TableSkeleton rows={3} columns={3} />;
  }
  if (access.isError) {
    return (
      <Card>
        <ErrorState
          title="Access could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => access.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <Card>
        <div className="flex flex-col gap-3">
          <h2 className="text-section-title">Why access cannot be withdrawn</h2>
          <p className="text-body">
            An investor sees a transaction because it signed an investment
            contract for it. Access comes from that contract, not from a
            setting, so it cannot be switched off here. It continues after the
            investment is repaid and closed, so the investor can still check the
            records it paid for.
          </p>
          <p className="text-body text-muted-foreground">
            An investor sees only the transactions it invested in: never your
            other transactions, and never another investor&apos;s money. It
            reads published reports only, never drafts.
          </p>
        </div>
      </Card>
      {access.data.length === 0 ? (
        <Card>
          <EmptyState
            title="No investor can see your records"
            description="An investor appears here once Prudent records its investment in one of your transactions."
          />
        </Card>
      ) : (
        <DataTable
          caption="Investors with access"
          rows={access.data}
          getRowKey={(row) => `${row.transaction.id}-${row.investor.id}`}
          getRowLink={(row) => (
            <Link href={`/investee/transactions/${row.transaction.id}`} />
          )}
          columns={[
            {
              key: "investor",
              header: "Investor",
              onPhone: "title",
              cell: (row) => row.investor.name,
            },
            {
              key: "transaction",
              header: "Transaction",
              onPhone: "detail",
              cell: (row) => (
                <span className="flex flex-col">
                  <span>{row.transaction.title}</span>
                  <span className="text-caption text-muted-foreground">
                    {row.transaction.reference}
                  </span>
                </span>
              ),
            },
            {
              key: "contract",
              header: "Contract",
              onPhone: "detail",
              cell: (row) =>
                `${formatDate(row.contractStartsOn)} to ${formatDate(row.contractEndsOn)}`,
            },
            {
              key: "state",
              header: "Investment",
              onPhone: "figure",
              cell: (row) =>
                row.closed ? (
                  <Badge variant="outline">Closed</Badge>
                ) : (
                  <Badge variant="neutral">Active</Badge>
                ),
            },
          ]}
        />
      )}
    </div>
  );
}
