import { describe, expect, it } from "vitest";
import { recommendationState, repaymentProblems } from "./repayment-rules.js";

describe("repaymentProblems", () => {
  it("accepts a repayment up to what is outstanding, received today", () => {
    expect(
      repaymentProblems(
        { amountKobo: 500, receivedOn: "2026-12-24" },
        500,
        "2026-12-24",
      ),
    ).toEqual([]);
  });

  it("refuses a repayment above what is outstanding, or with nothing outstanding", () => {
    expect(
      repaymentProblems(
        { amountKobo: 501, receivedOn: "2026-12-01" },
        500,
        "2026-12-24",
      ),
    ).toEqual([
      {
        path: "amountKobo",
        problem:
          "This is more than the principal still outstanding on this investment.",
      },
    ]);
    expect(
      repaymentProblems(
        { amountKobo: 1, receivedOn: "2026-12-01" },
        0,
        "2026-12-24",
      )[0]?.problem,
    ).toBe("Nothing is outstanding on this investment.");
  });

  it("refuses a date in the future or one that does not exist", () => {
    expect(
      repaymentProblems(
        { amountKobo: 1, receivedOn: "2026-12-25" },
        5,
        "2026-12-24",
      ),
    ).toEqual([
      {
        path: "receivedOn",
        problem: "The date received cannot be in the future.",
      },
    ]);
    expect(
      repaymentProblems(
        { amountKobo: 1, receivedOn: "2026-02-30" },
        5,
        "2026-12-24",
      ),
    ).toEqual([{ path: "receivedOn", problem: "Enter a real date." }]);
  });
});

describe("recommendationState", () => {
  it("is overdue after its due date until completed", () => {
    expect(recommendationState(false, "2026-12-24", "2026-12-24")).toBe("open");
    expect(recommendationState(false, "2026-12-23", "2026-12-24")).toBe(
      "overdue",
    );
    expect(recommendationState(true, "2026-12-01", "2026-12-24")).toBe(
      "completed",
    );
  });
});
