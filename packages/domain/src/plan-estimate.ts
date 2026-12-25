import { fromBig, toBig } from "./whole-numbers.js";

export interface PlanInput {
  principalsKobo: readonly number[];
  plannedVolumeKg: number | null;
  procurementKoboPerTonne: number | null;
  projectedSaleKoboPerTonne: number | null;
  /** Today's market price for the commodity, when there is one. */
  marketKoboPerTonne: number | null;
}

export type PlanWarning =
  | "purchase_cost_above_funding"
  | "purchase_cost_below_half_funding"
  | "sale_price_below_purchase_price"
  | "purchase_price_far_from_market"
  | "sale_price_far_from_market";

export interface PlanEstimate {
  fundingKobo: number;
  purchaseCostKobo: number | null;
  expectedSalesKobo: number | null;
  marginKobo: number | null;
  /** Basis points of the purchase cost, rounded towards zero. */
  marginBps: number | null;
  /** Advice only: none of these stops a transaction being saved. */
  warnings: PlanWarning[];
}

const KG_PER_TONNE = 1_000n;

/** Kilograms at a price per tonne, to the nearest kobo with halves up. */
function costOf(kg: bigint, koboPerTonne: number): bigint {
  return (kg * toBig(koboPerTonne) + KG_PER_TONNE / 2n) / KG_PER_TONNE;
}

/** True when a price is more than half as much again, or half less, than the market. */
function farFromMarket(price: number, market: number): boolean {
  const gap = toBig(price) - toBig(market);
  return (gap < 0n ? -gap : gap) * 2n > toBig(market);
}

/**
 * What a plan adds up to before transport, storage and other costs: the
 * funding, the cost of buying the planned volume, the sales it should bring
 * and the margin between them.
 */
export function planEstimate(input: PlanInput): PlanEstimate {
  const funding = input.principalsKobo.reduce(
    (total, principal) => total + toBig(principal),
    0n,
  );
  const kg =
    input.plannedVolumeKg === null ? null : toBig(input.plannedVolumeKg);
  const cost =
    kg === null || input.procurementKoboPerTonne === null
      ? null
      : costOf(kg, input.procurementKoboPerTonne);
  const sales =
    kg === null || input.projectedSaleKoboPerTonne === null
      ? null
      : costOf(kg, input.projectedSaleKoboPerTonne);
  const margin = cost === null || sales === null ? null : sales - cost;

  const warnings: PlanWarning[] = [];
  if (cost !== null && funding > 0n) {
    if (cost > funding) warnings.push("purchase_cost_above_funding");
    else if (cost * 2n < funding)
      warnings.push("purchase_cost_below_half_funding");
  }
  const { procurementKoboPerTonne: buy, projectedSaleKoboPerTonne: sell } =
    input;
  if (buy !== null && sell !== null && sell < buy) {
    warnings.push("sale_price_below_purchase_price");
  }
  const market = input.marketKoboPerTonne;
  if (market !== null && market > 0) {
    if (buy !== null && farFromMarket(buy, market)) {
      warnings.push("purchase_price_far_from_market");
    }
    if (sell !== null && farFromMarket(sell, market)) {
      warnings.push("sale_price_far_from_market");
    }
  }

  return {
    fundingKobo: fromBig(funding),
    purchaseCostKobo: cost === null ? null : fromBig(cost),
    expectedSalesKobo: sales === null ? null : fromBig(sales),
    marginKobo: margin === null ? null : fromBig(margin),
    marginBps:
      margin === null || cost === null || cost === 0n
        ? null
        : fromBig((margin * 10_000n) / cost),
    warnings,
  };
}
