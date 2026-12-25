"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { Pagination } from "@prudent/ui/components/pagination";
import { formatDate } from "@prudent/ui/lib/format";
import { lagosToday } from "@prudent/domain";
import { useState } from "react";
import Link from "next/link";
import { activitySentence } from "./activity-sentence";
import { useActivity } from "./portfolio-queries";

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

/** The audit trail, newest first, in plain words. */
export function ActivityList({
  transactionId,
  pageSize,
  paged = false,
  withoutSessions = false,
}: {
  transactionId: string | null;
  pageSize: number;
  /** Offer later pages; without it only the newest page shows. */
  paged?: boolean;
  /** Leave out sign-ins and sign-outs, as a short summary list does. */
  withoutSessions?: boolean;
}) {
  const [page, setPage] = useState(1);
  const activity = useActivity({
    transactionId,
    limit: pageSize,
    offset: (page - 1) * pageSize,
    withoutSessions,
  });
  if (activity.isPending) {
    return <ActivitySkeleton rows={Math.min(pageSize, 8)} />;
  }
  if (activity.isError) {
    return (
      <Card>
        <ErrorState
          title="Activity could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => activity.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  const { entries, total } = activity.data;
  if (entries.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No activity yet"
          description="Every change anyone makes, and every alert the rules raise, is recorded here."
        />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Card aria-busy={activity.isPlaceholderData}>
        <ol className="flex flex-col divide-y">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-body">{activitySentence(entry)}</span>
                {entry.transaction && (
                  <Link
                    href={`/prudent/transactions/${entry.transaction.id}`}
                    className="-my-2.5 w-fit py-2.5 text-caption text-muted-foreground hover:text-foreground"
                  >
                    {entry.transaction.reference} · {entry.transaction.title}
                  </Link>
                )}
              </span>
              <time
                dateTime={entry.at}
                className="shrink-0 text-caption text-muted-foreground tabular-nums"
              >
                {formatDate(lagosToday(new Date(entry.at)))},{" "}
                {TIME.format(new Date(entry.at))}
              </time>
            </li>
          ))}
        </ol>
      </Card>
      {paged && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          label="Activity"
        />
      )}
    </div>
  );
}

/** A card of sentence lines with a time on the right, as the list shows. */
function ActivitySkeleton({ rows }: { rows: number }) {
  return (
    <div
      aria-busy="true"
      className="flex flex-col divide-y rounded-card bg-card p-5 shadow-card sm:p-6"
    >
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:justify-between"
        >
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-72 max-w-full rounded-inner" />
            <Skeleton className="h-3 w-40 rounded-inner" />
          </div>
          <Skeleton className="h-3 w-28 rounded-inner" />
        </div>
      ))}
    </div>
  );
}
