import { isCalendarDate } from "./lagos-date.js";
import type { TermsProblem } from "./transaction-terms.js";
import { toBig } from "./whole-numbers.js";

/**
 * A repayment is money received, so it cannot be dated in the future, and it
 * repays principal, so it cannot be more than what is still outstanding.
 */
export function repaymentProblems(
  repayment: { amountKobo: number; receivedOn: string },
  outstandingPrincipalKobo: number,
  today: string,
): TermsProblem[] {
  const problems: TermsProblem[] = [];
  if (toBig(repayment.amountKobo) > toBig(outstandingPrincipalKobo)) {
    problems.push({
      path: "amountKobo",
      problem:
        outstandingPrincipalKobo === 0
          ? "Nothing is outstanding on this investment."
          : "This is more than the principal still outstanding on this investment.",
    });
  }
  if (!isCalendarDate(repayment.receivedOn)) {
    problems.push({ path: "receivedOn", problem: "Enter a real date." });
  } else if (repayment.receivedOn > today) {
    problems.push({
      path: "receivedOn",
      problem: "The date received cannot be in the future.",
    });
  }
  return problems;
}

type RecommendationState = "open" | "overdue" | "completed";

/** Overdue the day after its due date, until someone marks it completed. */
export function recommendationState(
  completed: boolean,
  dueOn: string,
  today: string,
): RecommendationState {
  if (completed) return "completed";
  return today > dueOn ? "overdue" : "open";
}
