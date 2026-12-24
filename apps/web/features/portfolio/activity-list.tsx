"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { formatDate } from "@prudent/ui/lib/format";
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
  limit,
  withoutSessions = false,
}: {
  transactionId: string | null;
  limit: number;
  /** Leave out sign-ins and sign-outs, as a short summary list does. */
  withoutSessions?: boolean;
}) {
  const activity = useActivity(transactionId, limit, withoutSessions);
  if (activity.isPending) {
    return <Skeleton className="h-64 w-full rounded-card" />;
  }
  if (activity.isError) {
    return (
      <Card>
        <ErrorState
          title="Activity could not be loaded"
          description="The connection to Prudent failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => activity.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  if (activity.data.length === 0) {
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
    <Card>
      <ol className="flex flex-col divide-y">
        {activity.data.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
          >
            <span className="flex flex-col gap-0.5">
              <span className="text-body">{activitySentence(entry)}</span>
              {entry.transaction && (
                <Link
                  href={`/prudent/transactions/${entry.transaction.id}`}
                  className="w-fit text-caption text-muted-foreground hover:text-foreground"
                >
                  {entry.transaction.reference} · {entry.transaction.title}
                </Link>
              )}
            </span>
            <time
              dateTime={entry.at}
              className="shrink-0 text-caption text-muted-foreground tabular-nums"
            >
              {formatDate(entry.at.slice(0, 10))},{" "}
              {TIME.format(new Date(entry.at))}
            </time>
          </li>
        ))}
      </ol>
    </Card>
  );
}
