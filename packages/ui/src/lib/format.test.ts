import { describe, expect, it } from "vitest";
import { formatDate, formatPercent, formatTonnes } from "./format";

describe("formats", () => {
  it("writes dates as 24 Dec 2026", () => {
    expect(formatDate("2026-12-24")).toBe("24 Dec 2026");
    expect(formatDate("2027-03-01")).toBe("1 Mar 2027");
  });

  it("writes kilograms as tonnes without rounding", () => {
    expect(formatTonnes(500_000)).toBe("500 t");
    expect(formatTonnes(500)).toBe("0.5 t");
    expect(formatTonnes(1_234_567)).toBe("1,234.567 t");
  });

  it("writes basis points as a percentage", () => {
    expect(formatPercent(1000)).toBe("10%");
    expect(formatPercent(1250)).toBe("12.5%");
    expect(formatPercent(5)).toBe("0.05%");
  });
});
