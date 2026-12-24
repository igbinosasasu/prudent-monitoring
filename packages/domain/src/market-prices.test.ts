import { describe, expect, it } from "vitest";
import {
  daysBetween,
  decimalToScaled,
  estimatedMargin,
  isOutOfDate,
  lastDayOfMonth,
  minorUnitsToKobo,
  rateText,
  roomAboveBreakEvenBps,
} from "./market-prices.js";

describe("minorUnitsToKobo", () => {
  it("converts 445.17 US dollars at a rate of 1365 to exactly 60765705 kobo", () => {
    expect(minorUnitsToKobo(445_17, "1365")).toBe(60_765_705);
  });

  it("rounds to the nearest kobo, halves up", () => {
    // 1 cent at 0.5 naira per dollar is half a kobo.
    expect(minorUnitsToKobo(1, "0.5")).toBe(1);
    expect(minorUnitsToKobo(1, "0.49999999")).toBe(0);
    expect(minorUnitsToKobo(445_17, "1365.12345678")).toBe(60_771_201);
  });

  it("stays exact past 2^53 in the working", () => {
    expect(minorUnitsToKobo(9_000_000_000_00, "1500.12345678")).toBe(
      1_350_111_111_102_000,
    );
  });

  it("refuses a rate that is not a positive decimal", () => {
    expect(() => minorUnitsToKobo(100, "abc")).toThrow(RangeError);
    expect(() => minorUnitsToKobo(100, "0")).toThrow(RangeError);
  });
});

describe("decimalToScaled", () => {
  it("rounds to the places asked for, halves up", () => {
    expect(decimalToScaled("445.171479476899", 2)).toBe(445_17);
    expect(decimalToScaled("445.175", 2)).toBe(445_18);
    expect(decimalToScaled("445.1749", 2)).toBe(445_17);
    expect(decimalToScaled("445", 2)).toBe(445_00);
    expect(decimalToScaled("0.995", 2)).toBe(1_00);
  });

  it("refuses zero, negative, malformed and huge figures", () => {
    expect(decimalToScaled("0", 2)).toBeNull();
    expect(decimalToScaled("0.004", 2)).toBeNull();
    expect(decimalToScaled("-5", 2)).toBeNull();
    expect(decimalToScaled("", 2)).toBeNull();
    expect(decimalToScaled("1e3", 2)).toBeNull();
    expect(decimalToScaled("12.", 2)).toBeNull();
    expect(decimalToScaled("NaN", 2)).toBeNull();
    expect(decimalToScaled("99999999999999999", 2)).toBeNull();
  });
});

describe("rateText", () => {
  it("keeps up to eight decimal places and drops trailing zeros", () => {
    expect(rateText("1365")).toBe("1365");
    expect(rateText("1365.500000")).toBe("1365.5");
    expect(rateText("1365.123456789")).toBe("1365.12345679");
    expect(rateText("0.00000001")).toBe("0.00000001");
  });

  it("refuses anything that is not a positive decimal", () => {
    expect(rateText("0")).toBeNull();
    expect(rateText("x")).toBeNull();
  });
});

describe("dates", () => {
  it("counts whole days between calendar dates", () => {
    expect(daysBetween("2026-11-30", "2026-12-24")).toBe(24);
    expect(daysBetween("2026-12-24", "2026-11-30")).toBe(-24);
    // Across the March clock change in other time zones, still whole days.
    expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
  });

  it("marks a price older than its limit as out of date", () => {
    expect(isOutOfDate("2026-11-09", "2026-12-24", 45)).toBe(false);
    expect(isOutOfDate("2026-11-08", "2026-12-24", 45)).toBe(true);
  });

  it("finds the last day of a month, leap years included", () => {
    expect(lastDayOfMonth(2026, 11)).toBe("2026-11-30");
    expect(lastDayOfMonth(2028, 2)).toBe("2028-02-29");
    expect(lastDayOfMonth(2026, 12)).toBe("2026-12-31");
  });
});

describe("estimatedMargin", () => {
  it("is today's price less the procurement price, per tonne and in bps", () => {
    expect(estimatedMargin(607_657_05, 520_000_00)).toEqual({
      koboPerTonne: 87_657_05,
      bps: 1_685,
    });
  });

  it("is negative when today's price is below the procurement price", () => {
    expect(estimatedMargin(450_000_00, 520_000_00)).toEqual({
      koboPerTonne: -70_000_00,
      bps: -1_346,
    });
  });

  it("refuses a procurement price of zero", () => {
    expect(() => estimatedMargin(1, 0)).toThrow(RangeError);
  });
});

describe("roomAboveBreakEvenBps", () => {
  it("is how far the price can fall before break-even, rounded down", () => {
    // From 600,000 to 450,000 is a fall of a quarter.
    expect(roomAboveBreakEvenBps(600_000_00, 450_000_00)).toBe(2_500);
    expect(roomAboveBreakEvenBps(3, 1)).toBe(6_666);
  });

  it("is negative, rounded down, when the price is below break-even", () => {
    expect(roomAboveBreakEvenBps(3, 4)).toBe(-3_334);
    expect(roomAboveBreakEvenBps(100, 150)).toBe(-5_000);
  });

  it("refuses a price of zero", () => {
    expect(() => roomAboveBreakEvenBps(0, 1)).toThrow(RangeError);
  });
});
