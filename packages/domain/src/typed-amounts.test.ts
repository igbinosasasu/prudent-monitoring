import { describe, expect, it } from "vitest";
import { nairaToKobo, percentToBps, tonnesToKg } from "./typed-amounts.js";

describe("nairaToKobo", () => {
  it('parses "1,400,000.50" naira to exactly 140000050 kobo', () => {
    expect(nairaToKobo("1,400,000.50")).toEqual({ ok: true, value: 140000050 });
  });

  it("refuses three decimal places", () => {
    expect(nairaToKobo("1,400,000.505")).toEqual({
      ok: false,
      problem: "Use at most 2 decimal places.",
    });
  });

  it("reads whole naira, one decimal and no commas", () => {
    expect(nairaToKobo("  250000 ")).toEqual({ ok: true, value: 25000000 });
    expect(nairaToKobo("0.1")).toEqual({ ok: true, value: 10 });
  });

  it("refuses misplaced commas, signs, letters and empty text", () => {
    for (const text of ["1,40,000", "-5", "12a", "1.", ".5", "1,000,00"]) {
      expect(nairaToKobo(text)).toEqual({
        ok: false,
        problem: "Enter a number, like 1,400,000.50.",
      });
    }
    expect(nairaToKobo(" ")).toEqual({
      ok: false,
      problem: "Enter an amount.",
    });
  });

  it("refuses an amount too large to store exactly", () => {
    expect(nairaToKobo("90,071,992,547,409.92")).toEqual({
      ok: false,
      problem: "That amount is too large.",
    });
    expect(nairaToKobo("90,071,992,547,409.91")).toEqual({
      ok: true,
      value: Number.MAX_SAFE_INTEGER,
    });
  });
});

describe("tonnesToKg", () => {
  it("parses 0.5 tonnes to 500 kilograms", () => {
    expect(tonnesToKg("0.5")).toEqual({ ok: true, value: 500 });
  });

  it("refuses a fraction of a kilogram", () => {
    expect(tonnesToKg("1.2345")).toEqual({
      ok: false,
      problem: "Use at most 3 decimal places.",
    });
  });
});

describe("percentToBps", () => {
  it("parses 12.5 percent to 1250 basis points", () => {
    expect(percentToBps("12.5")).toEqual({ ok: true, value: 1250 });
  });
});
