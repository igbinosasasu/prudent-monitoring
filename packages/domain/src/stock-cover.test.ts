import { describe, expect, it } from "vitest";
import {
  breakEvenPriceKoboPerTonne,
  stockCover,
  type StockCoverInput,
} from "./stock-cover.js";

const millionNaira = (amount: number) => amount * 1_000_000 * 100;
const tonnes = (amount: number) => amount * 1_000;

const alpha: StockCoverInput = {
  hasPublishedReport: true,
  unsoldVolumeKg: tonnes(80),
  priceKoboPerTonne: millionNaira(1.4),
  outstandingPrincipalKobo: millionNaira(80),
};

describe("stockCover", () => {
  it("is 1.4 for 80 tonnes at NGN 1.4m against 80m outstanding", () => {
    expect(stockCover(alpha)).toEqual({
      known: true,
      coverHundredths: 140,
      low: false,
    });
  });

  it("is low when the exact value is below 1, even if it shows as 0.99", () => {
    // 79,999 kg at NGN 1m per tonne is 79,999,000 naira against 80m.
    expect(
      stockCover({
        ...alpha,
        unsoldVolumeKg: 79_999,
        priceKoboPerTonne: millionNaira(1),
      }),
    ).toEqual({ known: true, coverHundredths: 99, low: true });
  });

  it("is not low at exactly 1", () => {
    expect(
      stockCover({ ...alpha, priceKoboPerTonne: millionNaira(1) }),
    ).toEqual({ known: true, coverHundredths: 100, low: false });
  });

  it("handles values far beyond 2^53 when multiplied", () => {
    const cover = stockCover({
      ...alpha,
      unsoldVolumeKg: 9_000_000_000,
      priceKoboPerTonne: 9_000_000_000,
      outstandingPrincipalKobo: 90_000_000_000_000,
    });
    expect(cover).toEqual({ known: true, coverHundredths: 90_000, low: false });
  });

  it.each([
    [{ hasPublishedReport: false }, "no_published_report"],
    [{ outstandingPrincipalKobo: 0 }, "nothing_outstanding"],
    [{ unsoldVolumeKg: 0 }, "all_sold"],
    [{ priceKoboPerTonne: null }, "no_price"],
  ] as const)("is unknown and never low when %o", (change, reason) => {
    const cover = stockCover({ ...alpha, ...change });
    expect(cover).toEqual({ known: false, reason });
    expect(cover).not.toHaveProperty("low");
  });
});

describe("breakEvenPriceKoboPerTonne", () => {
  it("is NGN 1m per tonne for Alpha", () => {
    expect(breakEvenPriceKoboPerTonne(millionNaira(80), tonnes(80))).toBe(
      millionNaira(1),
    );
  });

  it("rounds up so selling at it repays every kobo", () => {
    // 100 kobo over 3 kg is 33,333.33 kobo per tonne.
    expect(breakEvenPriceKoboPerTonne(100, 3)).toBe(33_334);
  });

  it("is null when nothing is left to sell", () => {
    expect(breakEvenPriceKoboPerTonne(millionNaira(80), 0)).toBeNull();
  });
});
