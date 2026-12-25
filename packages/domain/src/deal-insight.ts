import type { StockCover, StockCoverInput } from "./stock-cover.js";
import { stockCover } from "./stock-cover.js";
import { fromBig, toBig } from "./whole-numbers.js";

const KG_PER_TONNE = 1_000n;
const BASIS_POINTS = 10_000n;

/** The price-below-plan rule fires at this fall from the projected price. */
export const PRICE_BELOW_PLAN_BPS = 1_000;

/** The price falls the Market tab tests stock cover against, in basis points. */
export const PRICE_FALLS_BPS = [0, 1_000, 2_000] as const;

/**
 * True once today's price is at least 10% below the projected selling price.
 * Compared on whole numbers, so exactly 10% fires and 9.99% does not.
 */
export function priceBelowPlan(
  marketKoboPerTonne: number,
  projectedSaleKoboPerTonne: number,
): boolean {
  const projected = toBig(projectedSaleKoboPerTonne);
  const fall = projected - toBig(marketKoboPerTonne);
  return fall * BASIS_POINTS >= toBig(PRICE_BELOW_PLAN_BPS) * projected;
}

/**
 * How far today's price is below the projected price, in basis points of the
 * projected price, rounded towards zero; negative when it is above.
 */
export function priceFallBps(
  marketKoboPerTonne: number,
  projectedSaleKoboPerTonne: number,
): number {
  const projected = toBig(projectedSaleKoboPerTonne);
  if (projected <= 0n) {
    throw new RangeError("The projected price must be above zero");
  }
  return fromBig(
    ((projected - toBig(marketKoboPerTonne)) * BASIS_POINTS) / projected,
  );
}

export interface Profit {
  kobo: number;
  /** Basis points of the cost of buying the volume; negative for a loss. */
  bps: number;
}

/**
 * Selling a volume at one price after buying it at another, before transport,
 * storage and other costs. Both figures round towards zero.
 */
export function estimatedProfit(
  volumeKg: number,
  sellKoboPerTonne: number,
  buyKoboPerTonne: number,
): Profit {
  const buy = toBig(buyKoboPerTonne);
  if (buy <= 0n) throw new RangeError("The buying price must be above zero");
  const perTonne = toBig(sellKoboPerTonne) - buy;
  return {
    kobo: fromBig((toBig(volumeKg) * perTonne) / KG_PER_TONNE),
    bps: fromBig((perTonne * BASIS_POINTS) / buy),
  };
}

export type EarningsUnknownReason =
  | "no_procurement_price"
  | "no_projected_price"
  | "no_published_report"
  | "nothing_procured"
  | "no_price";

export type Earnings =
  | {
      known: true;
      volumeKg: number;
      sellKoboPerTonne: number;
      profit: Profit;
    }
  | { known: false; reason: EarningsUnknownReason };

export interface EarningsInput {
  plannedVolumeKg: number;
  /** From the current published report; null before the first. */
  procuredVolumeKg: number | null;
  procurementKoboPerTonne: number | null;
  projectedSaleKoboPerTonne: number | null;
  marketKoboPerTonne: number | null;
}

/**
 * What the plan expects to earn, and what the stock bought so far would earn
 * at today's price. A missing input gives its reason, never a zero.
 */
export function dealEarnings(input: EarningsInput): {
  plan: Earnings;
  today: Earnings;
} {
  const buy = input.procurementKoboPerTonne;
  const unknown = (reason: EarningsUnknownReason): Earnings => ({
    known: false,
    reason,
  });
  const known = (volumeKg: number, sell: number, buyAt: number): Earnings => ({
    known: true,
    volumeKg,
    sellKoboPerTonne: sell,
    profit: estimatedProfit(volumeKg, sell, buyAt),
  });

  let plan: Earnings;
  if (buy === null) plan = unknown("no_procurement_price");
  else if (input.projectedSaleKoboPerTonne === null) {
    plan = unknown("no_projected_price");
  } else {
    plan = known(input.plannedVolumeKg, input.projectedSaleKoboPerTonne, buy);
  }

  let today: Earnings;
  if (buy === null) today = unknown("no_procurement_price");
  else if (input.procuredVolumeKg === null) {
    today = unknown("no_published_report");
  } else if (input.procuredVolumeKg <= 0) today = unknown("nothing_procured");
  else if (input.marketKoboPerTonne === null) today = unknown("no_price");
  else today = known(input.procuredVolumeKg, input.marketKoboPerTonne, buy);

  return { plan, today };
}

export interface CoverAtFall {
  fallBps: number;
  /** Today's price less the fall, rounded down; null without a price. */
  priceKoboPerTonne: number | null;
  cover: StockCover;
}

/** Stock cover today and if the price fell by each of PRICE_FALLS_BPS. */
export function coverUnderFalls(input: StockCoverInput): CoverAtFall[] {
  return PRICE_FALLS_BPS.map((fallBps) => {
    const priceKoboPerTonne =
      input.priceKoboPerTonne === null
        ? null
        : fromBig(
            (toBig(input.priceKoboPerTonne) * (BASIS_POINTS - toBig(fallBps))) /
              BASIS_POINTS,
          );
    return {
      fallBps,
      priceKoboPerTonne,
      cover: stockCover({ ...input, priceKoboPerTonne }),
    };
  });
}

/** Unsold stock at a price per tonne, rounded down to the kobo. */
export function stockValueKobo(
  unsoldVolumeKg: number,
  priceKoboPerTonne: number,
): number {
  return fromBig(
    (toBig(unsoldVolumeKg) * toBig(priceKoboPerTonne)) / KG_PER_TONNE,
  );
}

/** Amounts added up per key, largest first, ties in key order. */
export function totalsByKey(
  entries: readonly { key: string; kobo: number }[],
): { key: string; kobo: number }[] {
  const totals = new Map<string, bigint>();
  for (const entry of entries) {
    totals.set(entry.key, (totals.get(entry.key) ?? 0n) + toBig(entry.kobo));
  }
  return [...totals]
    .map(([key, kobo]) => ({ key, kobo: fromBig(kobo) }))
    .sort((a, b) => b.kobo - a.kobo || a.key.localeCompare(b.key));
}

export interface DueEntry {
  /** YYYY-MM-DD */
  dueOn: string;
  outstandingKobo: number;
  repaidKobo: number;
}

/** Principal still owed and already repaid, per due date, earliest first. */
export function owedByDueDate(entries: readonly DueEntry[]): DueEntry[] {
  const byDate = new Map<string, { outstanding: bigint; repaid: bigint }>();
  for (const entry of entries) {
    const sum = byDate.get(entry.dueOn) ?? { outstanding: 0n, repaid: 0n };
    byDate.set(entry.dueOn, {
      outstanding: sum.outstanding + toBig(entry.outstandingKobo),
      repaid: sum.repaid + toBig(entry.repaidKobo),
    });
  }
  return [...byDate]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dueOn, sum]) => ({
      dueOn,
      outstandingKobo: fromBig(sum.outstanding),
      repaidKobo: fromBig(sum.repaid),
    }));
}

export interface VisitFigures {
  reportId: string;
  /** YYYY-MM-DD */
  visitedOn: string;
  publishedAt: Date;
  procuredVolumeKg: number;
  soldVolumeKg: number;
}

/**
 * Procured and sold at each published visit, by visit date. Two reports on
 * one day keep the order they were published in.
 */
export function visitHistory<T extends VisitFigures>(
  published: readonly T[],
): T[] {
  return [...published].sort(
    (a, b) =>
      a.visitedOn.localeCompare(b.visitedOn) ||
      a.publishedAt.getTime() - b.publishedAt.getTime(),
  );
}
