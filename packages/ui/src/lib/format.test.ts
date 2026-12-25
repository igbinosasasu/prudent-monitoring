import { describe, expect, it } from "vitest";
import {
  formatCover,
  formatDate,
  formatFileSize,
  formatNairaWords,
  formatPercent,
  formatTonnes,
} from "./format";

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
    expect(formatPercent(-565)).toBe("-5.65%");
    expect(formatPercent(-5)).toBe("-0.05%");
  });
});

describe("formatCover", () => {
  it("shows hundredths with two places", () => {
    expect(formatCover(140)).toBe("1.40");
    expect(formatCover(85)).toBe("0.85");
    expect(formatCover(1205)).toBe("12.05");
  });
});

describe("formatFileSize", () => {
  it("shows kilobytes below a megabyte and megabytes above", () => {
    expect(formatFileSize(10)).toBe("1 KB");
    expect(formatFileSize(524_288)).toBe("512 KB");
    expect(formatFileSize(3_565_158)).toBe("3.4 MB");
  });
});

describe("formatNairaWords", () => {
  it("reads an amount in millions, billions or thousands", () => {
    expect(formatNairaWords(500_000_000)).toBe("₦5 million");
    expect(formatNairaWords(525_000_000)).toBe("₦5.25 million");
    expect(formatNairaWords(529_999_999)).toBe("₦5.29 million");
    expect(formatNairaWords(120_000_000_000)).toBe("₦1.2 billion");
    expect(formatNairaWords(250_000_000_000_000)).toBe("₦2,500 billion");
    expect(formatNairaWords(25_000_000)).toBe("₦250 thousand");
  });

  it("gives the plain amount under a thousand naira", () => {
    expect(formatNairaWords(99_950)).toBe("₦999");
    expect(formatNairaWords(0)).toBe("₦0");
  });
});
