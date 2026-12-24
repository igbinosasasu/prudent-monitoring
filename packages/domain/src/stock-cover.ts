import { divideRoundingUp, fromBig, toBig } from "./whole-numbers.js";

const KG_PER_TONNE = 1_000n;

export type StockCoverUnknownReason =
  "no_published_report" | "nothing_outstanding" | "all_sold" | "no_price";

export type StockCover =
  | {
      known: true;
      /** Cover times 100, rounded down: 140 is shown as 1.40. */
      coverHundredths: number;
      /** Decided on the exact value, never on the rounded one. */
      low: boolean;
    }
  | { known: false; reason: StockCoverUnknownReason };

export interface StockCoverInput {
  hasPublishedReport: boolean;
  unsoldVolumeKg: number;
  priceKoboPerTonne: number | null;
  outstandingPrincipalKobo: number;
}

// Cover is the value of unsold stock against what is still owed. An unknown
// cover carries no `low` flag, so it can never raise an alert.
export function stockCover(input: StockCoverInput): StockCover {
  if (!input.hasPublishedReport) {
    return { known: false, reason: "no_published_report" };
  }
  const outstanding = toBig(input.outstandingPrincipalKobo);
  if (outstanding <= 0n) return { known: false, reason: "nothing_outstanding" };
  const unsold = toBig(input.unsoldVolumeKg);
  if (unsold <= 0n) return { known: false, reason: "all_sold" };
  if (input.priceKoboPerTonne === null) {
    return { known: false, reason: "no_price" };
  }

  const stockValueTimesThousand = unsold * toBig(input.priceKoboPerTonne);
  const owedTimesThousand = outstanding * KG_PER_TONNE;
  return {
    known: true,
    coverHundredths: fromBig(
      (stockValueTimesThousand * 100n) / owedTimesThousand,
    ),
    low: stockValueTimesThousand < owedTimesThousand,
  };
}

/**
 * The price per tonne at which selling the unsold stock repays what is owed.
 * Rounded up, so selling at it never leaves a kobo unpaid. Null when nothing
 * is left to sell.
 */
export function breakEvenPriceKoboPerTonne(
  outstandingPrincipalKobo: number,
  unsoldVolumeKg: number,
): number | null {
  const unsold = toBig(unsoldVolumeKg);
  if (unsold <= 0n) return null;
  return fromBig(
    divideRoundingUp(toBig(outstandingPrincipalKobo) * KG_PER_TONNE, unsold),
  );
}
