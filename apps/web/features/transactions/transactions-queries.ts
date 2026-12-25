import { api, connection, HttpError } from "@prudent/api-client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export type TransactionSummary = Awaited<
  ReturnType<typeof api.transactions.list>
>[number];
export type TransactionDetail = Awaited<
  ReturnType<typeof api.transactions.read>
>;
export type CreateTransactionInput = api.transactions.create.Body;
export type PastDeal = Awaited<
  ReturnType<typeof api.transactions.past_deals.pastDeals>
>[number];
type UpdateTransactionInput = api.transactions.update.Body;

// Every transaction query starts with this key, so one invalidation refreshes
// the list and every open detail.
const TRANSACTIONS_KEY = api.transactions.list.path();

const transactionsQueryOptions = queryOptions({
  queryKey: [TRANSACTIONS_KEY],
  queryFn: () => api.transactions.list(connection),
});

function transactionQueryOptions(id: string) {
  return queryOptions({
    queryKey: [TRANSACTIONS_KEY, id],
    queryFn: () => api.transactions.read(connection, id),
    // A 404 or any other refusal is an answer; only server trouble is retried.
    retry: (failures, error) =>
      !(error instanceof HttpError && error.status < 500) && failures < 3,
  });
}

/** The transactions the signed-in person may see; the API applies the scope. */
export function useTransactions() {
  return useQuery(transactionsQueryOptions);
}

export function useTransaction(id: string) {
  return useQuery(transactionQueryOptions(id));
}

function pastDealsQueryOptions(investeeId: string) {
  return queryOptions({
    queryKey: [api.transactions.past_deals.pastDeals.path({ investeeId })],
    queryFn: () =>
      api.transactions.past_deals.pastDeals(connection, { investeeId }),
  });
}

/** The investee's last five transactions, once an investee is chosen. */
export function usePastDeals(investeeId: string | null) {
  return useQuery({
    ...pastDealsQueryOptions(investeeId ?? ""),
    enabled: investeeId !== null,
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTransactionInput) =>
      api.transactions.create(connection, input),
    onSuccess: (created) => {
      queryClient.setQueryData(
        transactionQueryOptions(created.id).queryKey,
        created,
      );
      return queryClient.invalidateQueries({
        queryKey: [TRANSACTIONS_KEY],
        exact: true,
      });
    },
  });
}

export function useUpdateTransaction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateTransactionInput) =>
      api.transactions.update(connection, id, changes),
    onSuccess: (updated) => {
      queryClient.setQueryData(transactionQueryOptions(id).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: [TRANSACTIONS_KEY] });
    },
  });
}
