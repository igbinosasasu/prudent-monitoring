import { api, connection } from "@prudent/api-client";
import { useQuery } from "@tanstack/react-query";

export type Alert = Awaited<ReturnType<typeof api.transactions.alerts>>[number];

export function useAlerts(transactionId: string) {
  return useQuery({
    // Under the transactions key, so any change that refreshes the
    // transaction refreshes its alerts too.
    queryKey: [api.transactions.list.path(), transactionId, "alerts"],
    queryFn: () => api.transactions.alerts(connection, transactionId),
  });
}
