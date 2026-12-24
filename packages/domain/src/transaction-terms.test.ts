import { describe, expect, it } from "vitest";
import {
  transactionTermsProblems,
  type TransactionTerms,
} from "./transaction-terms.js";

const investment = {
  investorId: "investor-a",
  principalDueOn: "2026-12-31",
  contractStartsOn: "2026-01-01",
  contractEndsOn: "2026-12-31",
};

const valid: TransactionTerms = {
  startsOn: "2026-01-01",
  endsOn: "2026-12-31",
  investments: [investment],
  milestones: [{ dueOn: "2026-03-31" }],
};

describe("transactionTermsProblems", () => {
  it("accepts terms that meet every rule", () => {
    expect(transactionTermsProblems(valid)).toEqual([]);
  });

  it("refuses an end before the start", () => {
    expect(
      transactionTermsProblems({ ...valid, endsOn: "2025-12-31" }),
    ).toEqual([
      { path: "endsOn", problem: "This must be on or after the start date." },
    ]);
  });

  it("names a date that does not exist, without also comparing it", () => {
    expect(
      transactionTermsProblems({
        ...valid,
        startsOn: "2026-02-30",
        milestones: [{ dueOn: "2026-02-29" }],
      }),
    ).toEqual([
      { path: "startsOn", problem: "Enter a real date." },
      { path: "milestones.0.dueOn", problem: "Enter a real date." },
    ]);
  });

  it("refuses the same investor twice and a contract that ends first", () => {
    expect(
      transactionTermsProblems({
        ...valid,
        investments: [
          investment,
          { ...investment, contractEndsOn: "2025-06-30" },
        ],
      }),
    ).toEqual([
      {
        path: "investments.1.investorId",
        problem: "This investor is already listed.",
      },
      {
        path: "investments.1.contractEndsOn",
        problem: "This must be on or after the start date.",
      },
    ]);
  });

  it("checks each investment date exists", () => {
    expect(
      transactionTermsProblems({
        ...valid,
        investments: [
          {
            ...investment,
            principalDueOn: "x",
            contractStartsOn: "2026-13-01",
          },
        ],
      }),
    ).toEqual([
      { path: "investments.0.principalDueOn", problem: "Enter a real date." },
      { path: "investments.0.contractStartsOn", problem: "Enter a real date." },
    ]);
  });
});
