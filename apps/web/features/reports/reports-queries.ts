import { api, connection, HttpError } from "@prudent/api-client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export type ReportDetail = Awaited<ReturnType<typeof api.reports.read>>;
export type ReportVersion = ReportDetail["versions"][number];
export type ReportSummary = Awaited<
  ReturnType<typeof api.transactions.reports.forTransaction>
>[number];
export type AwaitingVerification = Awaited<
  ReturnType<typeof api.reports.awaiting_verification.awaitingVerification>
>[number];
export type PublishPreview = Awaited<ReturnType<typeof api.reports.preview>>;
export type CreateReportInput = api.transactions.reports.create.Body;
export type UpdateDraftInput = api.reports.draft.updateDraft.Body;

// Reports change the transaction's figures and alerts, so a change refreshes
// both key families.
const REPORTS_KEY = "/api/reports";
const TRANSACTIONS_KEY = api.transactions.list.path();

const noRetryOnRefusal = (failures: number, error: Error) =>
  !(error instanceof HttpError && error.status < 500) && failures < 3;

function reportQueryOptions(id: string) {
  return queryOptions({
    queryKey: [REPORTS_KEY, id],
    queryFn: () => api.reports.read(connection, id),
    retry: noRetryOnRefusal,
  });
}

export function useReport(id: string) {
  return useQuery(reportQueryOptions(id));
}

export function useTransactionReports(transactionId: string) {
  return useQuery({
    queryKey: [TRANSACTIONS_KEY, transactionId, "reports"],
    queryFn: () =>
      api.transactions.reports.forTransaction(connection, transactionId),
    retry: noRetryOnRefusal,
  });
}

export function useAwaitingVerification() {
  return useQuery({
    queryKey: [REPORTS_KEY, "awaiting-verification"],
    queryFn: () =>
      api.reports.awaiting_verification.awaitingVerification(connection),
  });
}

export function usePublishPreview(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [REPORTS_KEY, id, "preview"],
    queryFn: () => api.reports.preview(connection, id),
    enabled,
    retry: noRetryOnRefusal,
  });
}

function useRefreshAfter() {
  const queryClient = useQueryClient();
  return (report: ReportDetail) => {
    queryClient.setQueryData(reportQueryOptions(report.id).queryKey, report);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: [REPORTS_KEY] }),
      queryClient.invalidateQueries({ queryKey: [TRANSACTIONS_KEY] }),
    ]);
  };
}

export function useCreateReport(transactionId: string) {
  const refresh = useRefreshAfter();
  return useMutation({
    mutationFn: (input: CreateReportInput) =>
      api.transactions.reports.create(connection, transactionId, input),
    onSuccess: refresh,
  });
}

export function useUpdateDraft(id: string) {
  const refresh = useRefreshAfter();
  return useMutation({
    mutationFn: (changes: UpdateDraftInput) =>
      api.reports.draft.updateDraft(connection, id, changes),
    onSuccess: refresh,
  });
}

export type WorkflowStep =
  | { kind: "submit" }
  | { kind: "verify" }
  | { kind: "publish" }
  | { kind: "sendBack"; note: string }
  | { kind: "amend"; reason: string };

export function useReportStep(id: string) {
  const refresh = useRefreshAfter();
  return useMutation({
    mutationFn: (step: WorkflowStep) => {
      switch (step.kind) {
        case "submit":
          return api.reports.submit(connection, id);
        case "verify":
          return api.reports.verify(connection, id);
        case "publish":
          return api.reports.publish(connection, id);
        case "sendBack":
          return api.reports.send_back.sendBack(connection, id, {
            note: step.note,
          });
        case "amend":
          return api.reports.amendments.amend(connection, id, {
            reason: step.reason,
          });
      }
    },
    onSuccess: refresh,
  });
}

export function useAddEvidence(id: string) {
  const refresh = useRefreshAfter();
  return useMutation({
    mutationFn: (file: File) =>
      api.reports.evidence.addEvidence(connection, id, { file }),
    onSuccess: refresh,
  });
}

export function useRemoveEvidence(id: string) {
  const refresh = useRefreshAfter();
  return useMutation({
    mutationFn: (evidenceId: string) =>
      api.reports.evidence.removeEvidence(connection, id, evidenceId),
    onSuccess: refresh,
  });
}

/** Served by the API, which checks access, as an attachment. */
export function evidenceDownloadPath(evidenceId: string): string {
  return api.evidence.file.download.path(evidenceId);
}
