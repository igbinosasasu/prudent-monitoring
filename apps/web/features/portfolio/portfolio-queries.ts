import { api, connection } from "@prudent/api-client";
import { queryOptions, useQuery } from "@tanstack/react-query";

export type Portfolio = Awaited<ReturnType<typeof api.portfolio.read>>;
export type PortfolioTransaction = Portfolio["transactions"][number];
export type ActivityEntry = Awaited<ReturnType<typeof api.activity>>[number];

const portfolioQueryOptions = queryOptions({
  queryKey: [api.portfolio.read.path()],
  queryFn: () => api.portfolio.read(connection),
});

function activityQueryOptions(transactionId: string | null, limit: number) {
  return queryOptions({
    queryKey: [api.activity.METADATA.path, transactionId, limit],
    queryFn: () =>
      api.activity(connection, {
        ...(transactionId ? { transactionId } : {}),
        limit,
      }),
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

export function useActivity(transactionId: string | null, limit: number) {
  return useQuery(activityQueryOptions(transactionId, limit));
}

export function useAccess() {
  return useQuery(accessQueryOptions);
}
