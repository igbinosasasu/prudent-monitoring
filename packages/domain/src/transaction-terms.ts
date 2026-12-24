import { isCalendarDate } from "./lagos-date.js";

export interface TermsInvestment {
  investorId: string;
  principalDueOn: string;
  contractStartsOn: string;
  contractEndsOn: string;
}

export interface TransactionTerms {
  startsOn: string;
  endsOn: string;
  investments: readonly TermsInvestment[];
  milestones: readonly { dueOn: string }[];
}

export interface TermsProblem {
  /** Dotted path of the field, with list positions: investments.1.investorId */
  path: string;
  problem: string;
}

const NOT_A_DATE = "Enter a real date.";

function dateProblems(
  path: string,
  date: string,
  startPath: string | null,
  start: string | null,
): TermsProblem[] {
  if (!isCalendarDate(date)) return [{ path, problem: NOT_A_DATE }];
  if (
    start !== null &&
    startPath !== null &&
    isCalendarDate(start) &&
    date < start
  ) {
    return [{ path, problem: "This must be on or after the start date." }];
  }
  return [];
}

/**
 * The rules a transaction's terms must meet beyond each field's own format:
 * dates exist and end after they start, and each investor appears once.
 */
export function transactionTermsProblems(
  terms: TransactionTerms,
): TermsProblem[] {
  const problems: TermsProblem[] = [
    ...dateProblems("startsOn", terms.startsOn, null, null),
    ...dateProblems("endsOn", terms.endsOn, "startsOn", terms.startsOn),
  ];

  const seen = new Set<string>();
  terms.investments.forEach((investment, index) => {
    const at = `investments.${index}`;
    if (seen.has(investment.investorId)) {
      problems.push({
        path: `${at}.investorId`,
        problem: "This investor is already listed.",
      });
    }
    seen.add(investment.investorId);
    problems.push(
      ...dateProblems(
        `${at}.principalDueOn`,
        investment.principalDueOn,
        null,
        null,
      ),
      ...dateProblems(
        `${at}.contractStartsOn`,
        investment.contractStartsOn,
        null,
        null,
      ),
      ...dateProblems(
        `${at}.contractEndsOn`,
        investment.contractEndsOn,
        `${at}.contractStartsOn`,
        investment.contractStartsOn,
      ),
    );
  });

  terms.milestones.forEach((milestone, index) => {
    problems.push(
      ...dateProblems(`milestones.${index}.dueOn`, milestone.dueOn, null, null),
    );
  });
  return problems;
}
