import { api, connection } from "@prudent/api-client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export type CommodityPrices = Awaited<
  ReturnType<typeof api.prices.list>
>[number];
export type CurrentPrice = NonNullable<CommodityPrices["price"]>;
export type RefreshResult = Awaited<ReturnType<typeof api.prices.refresh>>;
type RecordPriceInput = api.commodities.prices.record.Body;

const pricesQueryOptions = queryOptions({
  queryKey: [api.prices.list.path()],
  queryFn: () => api.prices.list(connection),
});

/** Prices for the commodities the person may see; the API applies the scope. */
export function usePrices() {
  return useQuery(pricesQueryOptions);
}

// A new price can change cover and alerts on every page, so every cached
// view is refreshed.
export function useRefreshPrices() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.prices.refresh(connection),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useRecordPrice(commodityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPriceInput) =>
      api.commodities.prices.record(connection, commodityId, input),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
