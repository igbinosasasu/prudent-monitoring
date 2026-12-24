import { describe, expect, it } from "vitest";
import {
  canCloseInvestment,
  investorExposure,
  outstandingPrincipal,
  repaymentProblem,
} from "./exposure.js";

const millionNaira = (amount: number) => amount * 1_000_000 * 100;

describe("outstandingPrincipal", () => {
  it("leaves 80m of a 100m principal after 20m is repaid", () => {
    expect(
      outstandingPrincipal(millionNaira(100), [
        { amountKobo: millionNaira(20), reversesId: null },
      ]),
    ).toBe(millionNaira(80));
  });

  it("adds a reversed repayment back", () => {
    expect(
      outstandingPrincipal(millionNaira(100), [
        { amountKobo: millionNaira(20), reversesId: null },
        { amountKobo: millionNaira(20), reversesId: "first" },
        { amountKobo: millionNaira(5), reversesId: null },
      ]),
    ).toBe(millionNaira(95));
  });

  it("is the full principal with no repayments", () => {
    expect(outstandingPrincipal(millionNaira(50), [])).toBe(millionNaira(50));
  });

  it("refuses an amount that is not a whole number of kobo", () => {
    expect(() => outstandingPrincipal(10.5, [])).toThrow(RangeError);
  });
});

describe("investorExposure", () => {
  it("gives Investor A 130m across Alpha and Horizon", () => {
    expect(investorExposure([millionNaira(80), millionNaira(50)])).toBe(
      millionNaira(130),
    );
  });

  it("is zero with no investments", () => {
    expect(investorExposure([])).toBe(0);
  });

  it("refuses a total too large to represent exactly", () => {
    expect(() =>
      investorExposure([Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]),
    ).toThrow(RangeError);
  });
});

describe("repaymentProblem", () => {
  it("accepts a repayment up to the outstanding principal", () => {
    expect(repaymentProblem(millionNaira(80), millionNaira(80))).toBeNull();
  });

  it("refuses zero and negative amounts", () => {
    expect(repaymentProblem(0, millionNaira(80))).toBe("not_positive");
    expect(repaymentProblem(-1, millionNaira(80))).toBe("not_positive");
  });

  it("refuses more than is outstanding", () => {
    expect(repaymentProblem(millionNaira(80) + 1, millionNaira(80))).toBe(
      "above_outstanding",
    );
  });
});

describe("canCloseInvestment", () => {
  it("closes only when nothing is outstanding", () => {
    expect(canCloseInvestment(0)).toBe(true);
    expect(canCloseInvestment(1)).toBe(false);
  });
});
