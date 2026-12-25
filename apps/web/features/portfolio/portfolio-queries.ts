import { api, connection } from "@prudent/api-client";
import {
  keepPreviousData,
  queryOptions,
  useQuery,
} from "@tanstack/react-query";

export type Portfolio = Awaited<ReturnType<typeof api.portfolio.read>>;
export type PortfolioTransaction = Portfolio["transactions"][number];
export type ActivityEntry = Awaited<
  ReturnType<typeof api.activity>
>["entries"][number];

const portfolioQueryOptions = queryOptions({
  queryKey: [api.portfolio.read.path()],
  queryFn: () => api.portfolio.read(connection),
});

function activityQueryOptions(
  transactionId: string | null,
  limit: number,
  offset: number,
  withoutSessions: boolean,
) {
  return queryOptions({
    queryKey: [
      api.activity.METADATA.path,
      transactionId,
      limit,
      offset,
      withoutSessions,
    ],
    queryFn: () =>
      api.activity(connection, {
        ...(transactionId ? { transactionId } : {}),
        limit,
        offset,
        withoutSessions,
      }),
    // The current page stays on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

const accessQueryOptions = queryOptions({
  queryKey: [api.access.path()],
  queryFn: () => api.access(connection),
});

/** The home page figures for the signed-in person; the API applies the scope. */
export function usePortfolio() {
  return useQuery(portfolioQueryOptions);
}

export function useActivity({
  transactionId,
  limit,
  offset = 0,
  withoutSessions = false,
}: {
  transactionId: string | null;
  limit: number;
  offset?: number;
  withoutSessions?: boolean;
}) {
  return useQuery(
    activityQueryOptions(transactionId, limit, offset, withoutSessions),
  );
}

export function useAccess() {
  return useQuery(accessQueryOptions);
}
