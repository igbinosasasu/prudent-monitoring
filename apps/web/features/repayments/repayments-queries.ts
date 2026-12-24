import { api, connection } from "@prudent/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

type RepaymentInput = api.investments.repayments.record.Body;

// Money changes the transaction, its alerts, the home figures and the
// activity trail, so every cached view is refreshed.
function useMoneyMutation<Input>(send: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useRecordRepayment(investmentId: string) {
  return useMoneyMutation((input: RepaymentInput) =>
    api.investments.repayments.record(connection, investmentId, input),
  );
}

export function useReverseRepayment(repaymentId: string) {
  return useMoneyMutation((reason: string) =>
    api.repayments.reversal.reverse(connection, repaymentId, { reason }),
  );
}

export function useCloseInvestment(investmentId: string) {
  return useMoneyMutation(() =>
    api.investments.close(connection, investmentId),
  );
}
