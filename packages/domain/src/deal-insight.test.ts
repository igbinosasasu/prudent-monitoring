import { describe, expect, it } from "vitest";
import {
  coverUnderFalls,
  dealEarnings,
  estimatedProfit,
  owedByDueDate,
  priceBelowPlan,
  priceFallBps,
  stockValueKobo,
  totalsByKey,
  visitHistory,
} from "./deal-insight.js";

const MILLION = 1_000_000_00;

describe("estimatedProfit", () => {
  it("is exactly ₦32m on 80 t bought at ₦1.0m and priced at ₦1.4m", () => {
    expect(estimatedProfit(80_000, 1.4 * MILLION, 1 * MILLION)).toEqual({
      kobo: 32 * MILLION,
      bps: 4_000,
    });
  });

  it("is negative below the buying price, rounding towards zero", () => {
    expect(estimatedProfit(1, 99, 100)).toEqual({ kobo: 0, bps: -100 });
    expect(estimatedProfit(80_000, 0.9 * MILLION, 1 * MILLION)).toEqual({
      kobo: -8 * MILLION,
      bps: -1_000,
    });
  });

  it("refuses a buying price of zero", () => {
    expect(() => estimatedProfit(1, 1, 0)).toThrow(RangeError);
  });
});

describe("priceBelowPlan", () => {
  it("fires at exactly 10% below the projected price, not at 9.99%", () => {
    expect(priceBelowPlan(9_000, 10_000)).toBe(true);
    expect(priceBelowPlan(9_001, 10_000)).toBe(false);
    expect(priceBelowPlan(12_000, 10_000)).toBe(false);
  });
});

describe("priceFallBps", () => {
  it("measures the fall from the projected price, rounding towards zero", () => {
    expect(priceFallBps(9_001, 10_000)).toBe(999);
    expect(priceFallBps(12_000, 10_000)).toBe(-2_000);
    expect(() => priceFallBps(1, 0)).toThrow(RangeError);
  });
});

describe("dealEarnings", () => {
  const alpha = {
    plannedVolumeKg: 100_000,
    procuredVolumeKg: 80_000,
    procurementKoboPerTonne: 1 * MILLION,
    projectedSaleKoboPerTonne: 1.5 * MILLION,
    marketKoboPerTonne: 1.4 * MILLION,
  };

  it("works out the plan on planned volume and today on procured volume", () => {
    expect(dealEarnings(alpha)).toEqual({
      plan: {
        known: true,
        volumeKg: 100_000,
        sellKoboPerTonne: 1.5 * MILLION,
        profit: { kobo: 50 * MILLION, bps: 5_000 },
      },
      today: {
        known: true,
        volumeKg: 80_000,
        sellKoboPerTonne: 1.4 * MILLION,
        profit: { kobo: 32 * MILLION, bps: 4_000 },
      },
    });
  });

  it("gives a reason, never a zero, for each missing input", () => {
    const unknown = (reason: string) => ({ known: false, reason });
    expect(dealEarnings({ ...alpha, procurementKoboPerTonne: null })).toEqual({
      plan: unknown("no_procurement_price"),
      today: unknown("no_procurement_price"),
    });
    expect(
      dealEarnings({ ...alpha, projectedSaleKoboPerTonne: null }).plan,
    ).toEqual(unknown("no_projected_price"));
    expect(dealEarnings({ ...alpha, procuredVolumeKg: null }).today).toEqual(
      unknown("no_published_report"),
    );
    expect(dealEarnings({ ...alpha, procuredVolumeKg: 0 }).today).toEqual(
      unknown("nothing_procured"),
    );
    expect(dealEarnings({ ...alpha, marketKoboPerTonne: null }).today).toEqual(
      unknown("no_price"),
    );
  });
});

describe("coverUnderFalls", () => {
  it("tests cover today and at 10% and 20% lower prices", () => {
    const falls = coverUnderFalls({
      hasPublishedReport: true,
      unsoldVolumeKg: 80_000,
      priceKoboPerTonne: 1.4 * MILLION,
      outstandingPrincipalKobo: 100 * MILLION,
    });
    expect(
      falls.map(({ fallBps, priceKoboPerTonne, cover }) => [
        fallBps,
        priceKoboPerTonne,
        cover.known && cover.coverHundredths,
      ]),
    ).toEqual([
      [0, 140_000_000, 112],
      [1_000, 126_000_000, 100],
      [2_000, 112_000_000, 89],
    ]);
  });

  it("keeps the reason when cover cannot be known", () => {
    const falls = coverUnderFalls({
      hasPublishedReport: true,
      unsoldVolumeKg: 0,
      priceKoboPerTonne: null,
      outstandingPrincipalKobo: 100 * MILLION,
    });
    expect(falls.map((fall) => [fall.priceKoboPerTonne, fall.cover])).toEqual(
      [0, 1, 2].map(() => [null, { known: false, reason: "all_sold" }]),
    );
  });
});

describe("totals and dates", () => {
  it("values unsold stock, rounding down to the kobo", () => {
    expect(stockValueKobo(80_000, 1.4 * MILLION)).toBe(112 * MILLION);
    expect(stockValueKobo(1, 999)).toBe(0);
  });

  it("adds amounts per key, largest first, ties by key", () => {
    expect(
      totalsByKey([
        { key: "Sesame", kobo: 80 },
        { key: "Soybeans", kobo: 50 },
        { key: "Lithium", kobo: 50 },
        { key: "Sesame", kobo: 20 },
      ]),
    ).toEqual([
      { key: "Sesame", kobo: 100 },
      { key: "Lithium", kobo: 50 },
      { key: "Soybeans", kobo: 50 },
    ]);
  });

  it("groups what is owed and repaid by due date, earliest first", () => {
    expect(
      owedByDueDate([
        { dueOn: "2027-06-01", outstandingKobo: 50, repaidKobo: 0 },
        { dueOn: "2027-03-01", outstandingKobo: 80, repaidKobo: 20 },
        { dueOn: "2027-06-01", outstandingKobo: 10, repaidKobo: 5 },
      ]),
    ).toEqual([
      { dueOn: "2027-03-01", outstandingKobo: 80, repaidKobo: 20 },
      { dueOn: "2027-06-01", outstandingKobo: 60, repaidKobo: 5 },
    ]);
  });

  it("orders visits by visit date, then by publication", () => {
    const visit = (reportId: string, visitedOn: string, at: number) => ({
      reportId,
      visitedOn,
      publishedAt: new Date(at),
      procuredVolumeKg: 1,
      soldVolumeKg: 0,
    });
    expect(
      visitHistory([
        visit("c", "2027-02-01", 1),
        visit("b", "2027-01-01", 2),
        visit("a", "2027-01-01", 1),
      ]).map((v) => v.reportId),
    ).toEqual(["a", "b", "c"]);
  });
});
