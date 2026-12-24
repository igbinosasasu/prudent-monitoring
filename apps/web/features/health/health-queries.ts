import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, connection } from "@prudent/api-client";

const healthQueryOptions = queryOptions({
  queryKey: [api.health.read.path()],
  queryFn: () => api.health.read(connection),
});

export function useHealth() {
  return useQuery(healthQueryOptions);
}
