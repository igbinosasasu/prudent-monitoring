import { describe, expect, it } from "vitest";
import { planEstimate, type PlanInput } from "./plan-estimate.js";

const plan: PlanInput = {
  principalsKobo: [10_000_000_000, 4_000_000_000],
  plannedVolumeKg: 100_000,
  procurementKoboPerTonne: 120_000_000,
  projectedSaleKoboPerTonne: 150_000_000,
  marketKoboPerTonne: 130_000_000,
};

describe("planEstimate", () => {
  it("adds up funding, purchase cost, expected sales and the margin", () => {
    expect(planEstimate(plan)).toEqual({
      fundingKobo: 14_000_000_000,
      purchaseCostKobo: 12_000_000_000,
      expectedSalesKobo: 15_000_000_000,
      marginKobo: 3_000_000_000,
      marginBps: 2_500,
      warnings: [],
    });
  });

  it("rounds part tonnes to the nearest kobo, halves up", () => {
    const estimate = planEstimate({
      ...plan,
      plannedVolumeKg: 1,
      procurementKoboPerTonne: 500,
      projectedSaleKoboPerTonne: 499,
      marketKoboPerTonne: null,
    });
    expect(estimate.purchaseCostKobo).toBe(1);
    expect(estimate.expectedSalesKobo).toBe(0);
  });

  it("leaves out what it cannot work out yet", () => {
    expect(
      planEstimate({
        principalsKobo: [],
        plannedVolumeKg: null,
        procurementKoboPerTonne: 120_000_000,
        projectedSaleKoboPerTonne: null,
        marketKoboPerTonne: null,
      }),
    ).toEqual({
      fundingKobo: 0,
      purchaseCostKobo: null,
      expectedSalesKobo: null,
      marginKobo: null,
      marginBps: null,
      warnings: [],
    });
    expect(
      planEstimate({ ...plan, projectedSaleKoboPerTonne: null }).marginKobo,
    ).toBeNull();
  });

  it("gives no margin percentage when nothing is spent buying", () => {
    expect(
      planEstimate({ ...plan, plannedVolumeKg: 1, procurementKoboPerTonne: 1 })
        .marginBps,
    ).toBeNull();
  });

  it("warns when buying costs more than the funding, or less than half", () => {
    expect(
      planEstimate({ ...plan, principalsKobo: [11_000_000_000] }).warnings,
    ).toEqual(["purchase_cost_above_funding"]);
    expect(
      planEstimate({ ...plan, principalsKobo: [24_000_000_001] }).warnings,
    ).toEqual(["purchase_cost_below_half_funding"]);
    expect(
      planEstimate({ ...plan, principalsKobo: [24_000_000_000] }).warnings,
    ).toEqual([]);
  });

  it("warns when the selling price is below the buying price", () => {
    expect(
      planEstimate({ ...plan, projectedSaleKoboPerTonne: 119_999_999 })
        .warnings,
    ).toEqual(["sale_price_below_purchase_price"]);
  });

  it("warns when a price is more than 50% away from the market", () => {
    expect(
      planEstimate({
        ...plan,
        procurementKoboPerTonne: 64_999_999,
        projectedSaleKoboPerTonne: 195_000_001,
        principalsKobo: [6_500_000_000],
      }).warnings,
    ).toEqual(["purchase_price_far_from_market", "sale_price_far_from_market"]);
    expect(
      planEstimate({
        ...plan,
        procurementKoboPerTonne: 65_000_000,
        projectedSaleKoboPerTonne: 195_000_000,
        principalsKobo: [6_500_000_000],
      }).warnings,
    ).toEqual([]);
  });

  it("does not compare with a market price of zero", () => {
    expect(planEstimate({ ...plan, marketKoboPerTonne: 0 }).warnings).toEqual(
      [],
    );
  });
});
