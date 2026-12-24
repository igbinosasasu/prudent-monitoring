import { api, connection } from "@prudent/api-client";
import { queryOptions, useQuery } from "@tanstack/react-query";

const commoditiesQueryOptions = queryOptions({
  queryKey: [api.commodities.list.path()],
  queryFn: () => api.commodities.list(connection),
  // The list changes only when Prudent adds a commodity, which this app cannot.
  staleTime: Infinity,
});

export function useCommodities() {
  return useQuery(commoditiesQueryOptions);
}
