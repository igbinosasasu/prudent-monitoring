"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { Skeleton, TableSkeleton } from "@prudent/ui/components/skeleton";
import Link from "next/link";
import { useState } from "react";
import type { Portal } from "@/features/session/portals";
import {
  byStatus,
  StatusFilter,
  TransactionStatus,
  type StatusChoice,
} from "./status-filter";
import { useTransactions } from "./transactions-queries";

// What the outstanding figure means differs by portal, so the headline says it.
const HEADLINE_CONTEXT: Record<Portal, (count: number) => string> = {
  prudent: (count) =>
    `Across ${count} ${count === 1 ? "transaction" : "transactions"} and every investor.`,
  investor: (count) =>
    `Your own principal, across ${count} ${count === 1 ? "transaction" : "transactions"}.`,
  investee: (count) =>
    `Owed to your investors, across ${count} ${count === 1 ? "transaction" : "transactions"}.`,
};

const EMPTY_DESCRIPTION: Record<Portal, string> = {
  prudent: "Transactions appear here once they are created for an investee.",
  investor:
    "Transactions you have invested in appear here once Prudent records them.",
  investee:
    "Your business's transactions appear here once Prudent records them.",
};

export function TransactionList({ portal }: { portal: Portal }) {
  const transactions = useTransactions();
  const [showing, setShowing] = useState<StatusChoice>("all");

  if (transactions.isPending) {
    return (
      <div className="flex flex-col gap-8" aria-busy="true">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-56 rounded-inner" />
          <Skeleton className="h-5 w-72 rounded-inner" />
        </div>
        <TableSkeleton columns={5} />
      </div>
    );
  }

  if (transactions.isError) {
    return (
      <Card>
        <ErrorState
          title="Transactions could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => transactions.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  if (transactions.data.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No transactions yet"
          description={EMPTY_DESCRIPTION[portal]}
          action={
            portal === "prudent" ? (
              <Button
                variant="secondary"
                render={<Link href="/prudent/transactions/new" />}
              >
                New transaction
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  }

  const rows = byStatus(transactions.data, showing);
  const outstanding = rows.reduce(
    (total, row) => total + row.outstandingPrincipalKobo,
    0,
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <p className="text-headline-compact sm:text-headline">
          <MoneyFigure kobo={outstanding} style="summary" /> outstanding
        </p>
        <p className="text-body text-muted-foreground">
          {HEADLINE_CONTEXT[portal](rows.length)}
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <StatusFilter value={showing} onChange={setShowing} />
        {rows.length === 0 ? (
          <Card>
            <EmptyState
              title={`No ${showing} transactions`}
              description="Choose All to see every transaction."
            />
          </Card>
        ) : (
          <DataTable
            caption="Transactions"
            rows={rows}
            pageSize={10}
            getRowKey={(row) => row.id}
            getRowLink={(row) => (
              <Link href={`/${portal}/transactions/${row.id}`} />
            )}
            columns={[
              {
                key: "title",
                header: "Transaction",
                onPhone: "title",
                cell: (row) => (
                  <span className="flex flex-col">
                    <span>{row.title}</span>
                    <span className="text-caption text-muted-foreground">
                      {row.reference}
                    </span>
                  </span>
                ),
              },
              {
                key: "investee",
                header: "Investee",
                onPhone: "detail",
                cell: (row) => row.investee.name,
              },
              {
                key: "commodity",
                header: "Commodity",
                onPhone: "detail",
                cell: (row) => row.commodity.name,
              },
              {
                key: "status",
                header: "Status",
                onPhone: "detail",
                cell: (row) => (
                  <TransactionStatus
                    status={row.status}
                    completedAt={row.completedAt}
                  />
                ),
              },
              {
                key: "outstanding",
                header: "Outstanding",
                align: "end",
                onPhone: "figure",
                cell: (row) => (
                  <MoneyFigure
                    kobo={row.outstandingPrincipalKobo}
                    style="detail"
                  />
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
