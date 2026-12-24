import { fromBig, toBig } from "./whole-numbers.js";

export interface RepaymentEntry {
  amountKobo: number;
  /** Set when this row reverses an earlier repayment. */
  reversesId: string | null;
}

// A reversal is its own row rather than an edit, so the history keeps both the
// mistake and its correction; adding it back undoes the original repayment.
export function outstandingPrincipal(
  principalKobo: number,
  repayments: readonly RepaymentEntry[],
): number {
  let outstanding = toBig(principalKobo);
  for (const repayment of repayments) {
    const amount = toBig(repayment.amountKobo);
    outstanding += repayment.reversesId === null ? -amount : amount;
  }
  return fromBig(outstanding);
}

export function investorExposure(
  outstandingPrincipals: readonly number[],
): number {
  let exposure = 0n;
  for (const outstanding of outstandingPrincipals) {
    exposure += toBig(outstanding);
  }
  return fromBig(exposure);
}

export type RepaymentProblem = "not_positive" | "above_outstanding";

export function repaymentProblem(
  amountKobo: number,
  outstandingKobo: number,
): RepaymentProblem | null {
  const amount = toBig(amountKobo);
  if (amount <= 0n) return "not_positive";
  if (amount > toBig(outstandingKobo)) return "above_outstanding";
  return null;
}

// Closing is tied to the obligation being paid, not to a date, so an early
// repayment can close and an unpaid one never can.
export function canCloseInvestment(outstandingKobo: number): boolean {
  return toBig(outstandingKobo) === 0n;
}
