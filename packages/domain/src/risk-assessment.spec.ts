import type { PriceUsed } from "./risk-alerts.js";
import { describe, expect, it } from "vitest";
import {
  alertSeverity,
  breachKey,
  riskBreaches,
  type RiskInput,
} from "./risk-assessment.js";

const alpha: RiskInput = {
  plannedVolumeKg: 100_000,
  thresholdBps: 1_000,
  procurementKoboPerTonne: null,
  projectedSaleKoboPerTonne: null,
  report: { procuredVolumeKg: 80_000, soldVolumeKg: 0 },
  price: null,
  outstandingPrincipalKobo: 80_000_000_00,
  milestones: [],
  today: "2027-04-01",
};

describe("riskBreaches", () => {
  it("finds Alpha's shortfall at 80 of 100 tonnes against 10%", () => {
    expect(riskBreaches(alpha)).toEqual([
      {
        kind: "procurement_shortfall",
        plannedVolumeKg: 100_000,
        procuredVolumeKg: 80_000,
        thresholdBps: 1_000,
      },
    ]);
  });

  it("finds nothing at 95 tonnes, nor without a published report", () => {
    expect(
      riskBreaches({
        ...alpha,
        report: { procuredVolumeKg: 95_000, soldVolumeKg: 0 },
      }),
    ).toEqual([]);
    expect(riskBreaches({ ...alpha, report: null })).toEqual([]);
  });

  it("finds low cover only when a price is known, keeping the price used", () => {
    const price: PriceUsed = {
      koboPerTonne: 900_000_00,
      amountMinor: 659_34,
      currency: "USD",
      observedOn: "2027-03-31",
      sourceName: "IMF",
      origin: "live",
      rate: {
        nairaPerUnit: "1365",
        observedOn: "2027-04-02",
        sourceName: "ExchangeRate-API",
      },
    };
    const priced = {
      ...alpha,
      report: { procuredVolumeKg: 95_000, soldVolumeKg: 15_000 },
      price,
    };
    expect(riskBreaches(priced)).toEqual([
      {
        kind: "low_stock_cover",
        unsoldVolumeKg: 80_000,
        outstandingPrincipalKobo: 80_000_000_00,
        price,
      },
    ]);
    expect(
      riskBreaches({
        ...priced,
        price: { ...priced.price, koboPerTonne: 1_000_000_00 },
      }),
    ).toEqual([]);
  });

  it("finds each overdue milestone, and none once completed", () => {
    const milestones = [
      {
        id: "m1",
        title: "50 t in store",
        dueOn: "2027-03-31",
        completedOn: null,
      },
      { id: "m2", title: "All sold", dueOn: "2027-11-30", completedOn: null },
      {
        id: "m3",
        title: "Contract",
        dueOn: "2027-01-31",
        completedOn: "2027-01-20",
      },
    ];
    expect(riskBreaches({ ...alpha, report: null, milestones })).toEqual([
      {
        kind: "milestone_overdue",
        milestoneId: "m1",
        title: "50 t in store",
        dueOn: "2027-03-31",
      },
    ]);
  });
});

describe("price below plan", () => {
  const sesame: PriceUsed = {
    koboPerTonne: 1_350_000_00,
    amountMinor: 1_350_000_00,
    currency: "NGN",
    observedOn: "2027-03-31",
    sourceName: "Prudent demo data",
    origin: "simulated",
    rate: null,
  };
  const planned = {
    ...alpha,
    report: null,
    price: sesame,
    procurementKoboPerTonne: 1_200_000_00,
    projectedSaleKoboPerTonne: 1_500_000_00,
  };

  it("fires at exactly 10% below the projected price, not at 9.99%", () => {
    expect(riskBreaches(planned)).toEqual([
      {
        kind: "price_below_plan",
        projectedSaleKoboPerTonne: 1_500_000_00,
        procurementKoboPerTonne: 1_200_000_00,
        price: sesame,
      },
    ]);
    const nearly = { ...sesame, koboPerTonne: 1_350_150_00 };
    expect(riskBreaches({ ...planned, price: nearly })).toEqual([]);
  });

  it("needs a projected price and a market price", () => {
    expect(
      riskBreaches({ ...planned, projectedSaleKoboPerTonne: null }),
    ).toEqual([]);
    expect(riskBreaches({ ...planned, price: null })).toEqual([]);
  });

  it("is a warning, and critical once below the procurement price", () => {
    const details = {
      kind: "price_below_plan" as const,
      projectedSaleKoboPerTonne: 1_500_000_00,
      procurementKoboPerTonne: 1_200_000_00,
      price: sesame,
    };
    expect(alertSeverity(details)).toBe("warning");
    expect(
      alertSeverity({
        ...details,
        price: { ...sesame, koboPerTonne: 1_199_999_99 },
      }),
    ).toBe("critical");
    expect(
      alertSeverity({
        ...details,
        procurementKoboPerTonne: null,
        price: { ...sesame, koboPerTonne: 1 },
      }),
    ).toBe("warning");
  });
});

describe("alertSeverity", () => {
  const shortfall = (procuredVolumeKg: number) => ({
    kind: "procurement_shortfall" as const,
    plannedVolumeKg: 100_000,
    procuredVolumeKg,
    thresholdBps: 1_000,
  });

  it("makes a shortfall critical at twice its threshold", () => {
    expect(alertSeverity(shortfall(80_001))).toBe("warning");
    expect(alertSeverity(shortfall(80_000))).toBe("critical");
  });

  it("makes low cover critical and an overdue milestone a warning", () => {
    expect(
      alertSeverity({
        kind: "low_stock_cover",
        unsoldVolumeKg: 1,
        outstandingPrincipalKobo: 1,
        price: {
          koboPerTonne: 1,
          amountMinor: 1,
          currency: "NGN",
          observedOn: "2027-01-01",
          sourceName: "x",
          origin: "recorded",
          rate: null,
        },
      }),
    ).toBe("critical");
    expect(
      alertSeverity({
        kind: "milestone_overdue",
        milestoneId: "m",
        title: "t",
        dueOn: "2027-01-01",
      }),
    ).toBe("warning");
  });
});

describe("breachKey", () => {
  it("tells overdue milestones apart and other kinds by kind", () => {
    expect(
      breachKey({
        kind: "milestone_overdue",
        milestoneId: "m1",
        title: "t",
        dueOn: "d",
      }),
    ).toBe("milestone_overdue:m1");
    expect(
      breachKey({
        kind: "procurement_shortfall",
        plannedVolumeKg: 1,
        procuredVolumeKg: 0,
        thresholdBps: 1,
      }),
    ).toBe("procurement_shortfall");
  });
});
