import { api, connection } from "@prudent/api-client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export type Alert = Awaited<ReturnType<typeof api.alerts.alerts>>[number];
export type Recommendation = Alert["recommendations"][number];
export type RecommendationInput =
  api.alerts.recommendations.addRecommendation.Body;

const ALERTS_KEY = api.alerts.alerts.path();

export function useAlerts(transactionId: string) {
  return useQuery({
    // Under the transactions key, so any change that refreshes the
    // transaction refreshes its alerts too.
    queryKey: [api.transactions.list.path(), transactionId, "alerts"],
    queryFn: () => api.transactions.alerts(connection, transactionId),
  });
}

const visibleAlertsQueryOptions = queryOptions({
  queryKey: [ALERTS_KEY],
  queryFn: () => api.alerts.alerts(connection),
});

/** Every alert the signed-in person may see, open first. */
export function useVisibleAlerts() {
  return useQuery(visibleAlertsQueryOptions);
}

// Under the alerts key, so anything that refreshes alerts refreshes the count.
const openAlertCountQueryOptions = queryOptions({
  queryKey: [ALERTS_KEY, "open-count"],
  queryFn: () => api.alerts.open_count.openCount(connection),
});

/** How many alerts the person may see are open, for the sidebar. */
export function useOpenAlertCount() {
  return useQuery(openAlertCountQueryOptions);
}

export type RaiseRiskInput = api.transactions.risks.raise.Body;

export function useRaiseRisk(transactionId: string) {
  const refreshAll = useRefreshAll();
  return useMutation({
    mutationFn: (input: RaiseRiskInput) =>
      api.transactions.risks.raise(connection, transactionId, input),
    onSuccess: refreshAll,
  });
}

export function useCloseRisk(alertId: string) {
  const refreshAll = useRefreshAll();
  return useMutation({
    mutationFn: (note: string) =>
      api.alerts.close(connection, alertId, { note }),
    onSuccess: refreshAll,
  });
}

// A recommendation shows on the alerts page, the transaction's risks tab and
// the home page, so every cached view is refreshed.
function useRefreshAll() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

export function useAddRecommendation(alertId: string) {
  const refreshAll = useRefreshAll();
  return useMutation({
    mutationFn: (input: RecommendationInput) =>
      api.alerts.recommendations.addRecommendation(connection, alertId, input),
    onSuccess: refreshAll,
  });
}

export function useCompleteRecommendation() {
  const refreshAll = useRefreshAll();
  return useMutation({
    mutationFn: (recommendationId: string) =>
      api.recommendations.complete.completeRecommendation(
        connection,
        recommendationId,
      ),
    onSuccess: refreshAll,
  });
}
