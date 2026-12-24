import { api, connection } from "@prudent/api-client";
import { queryOptions, useQuery } from "@tanstack/react-query";

export type TransactionSummary = Awaited<
  ReturnType<typeof api.transactions.list>
>[number];

const transactionsQueryOptions = queryOptions({
  queryKey: [api.transactions.list.path()],
  queryFn: () => api.transactions.list(connection),
});

/** The transactions the signed-in person may see; the API applies the scope. */
export function useTransactions() {
  return useQuery(transactionsQueryOptions);
}
