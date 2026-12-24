import { Injectable } from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import {
  daysBetween,
  isOutOfDate,
  minorUnitsToKobo,
  rateText,
  type PriceUsed,
} from "@prudent/domain";
import type { CurrentPrice } from "./market.types";
import { MarketRepository } from "./market.repository";

export type PriceLookup =
  | { price: CurrentPrice; missing: null }
  | { price: null; missing: "no_price" | "no_rate" };

/**
 * The one way a price is read, so stock cover, alerts, the publish preview and
 * every page agree. The source's figure is converted to naira here, at the
 * newest rate, never when it is stored.
 */
@Injectable()
export class PriceReader {
  constructor(private readonly market: MarketRepository) {}

  async lookup(
    executor: DatabaseExecutor,
    commodityId: string,
    today: string,
  ): Promise<PriceLookup> {
    const stored = await this.market.latestPrice(executor, commodityId);
    if (!stored) return { price: null, missing: "no_price" };
    const { staleAfterDays } = stored;
    const base = {
      amountMinor: stored.amountMinor,
      currency: stored.currency,
      observedOn: stored.observedOn,
      origin: stored.origin,
      sourceName: stored.sourceName,
      sourceUrl: stored.sourceUrl,
      fetchedAt: stored.fetchedAt.toISOString(),
      ageDays: daysBetween(stored.observedOn, today),
      staleAfterDays,
    };
    const priceOld = isOutOfDate(stored.observedOn, today, staleAfterDays);
    if (stored.currency === "NGN") {
      return {
        price: {
          ...base,
          koboPerTonne: stored.amountMinor,
          rate: null,
          outOfDate: priceOld,
        },
        missing: null,
      };
    }
    const rate = await this.market.latestRate(executor, stored.currency, "NGN");
    const nairaPerUnit = rate && rateText(rate.rate);
    if (!rate || nairaPerUnit === null) {
      return { price: null, missing: "no_rate" };
    }
    return {
      price: {
        ...base,
        koboPerTonne: minorUnitsToKobo(stored.amountMinor, nairaPerUnit),
        rate: {
          nairaPerUnit,
          observedOn: rate.observedOn,
          fetchedAt: rate.fetchedAt.toISOString(),
          sourceName: rate.sourceName,
          sourceUrl: rate.sourceUrl,
        },
        outOfDate:
          priceOld || isOutOfDate(rate.observedOn, today, staleAfterDays),
      },
      missing: null,
    };
  }

  async current(
    executor: DatabaseExecutor,
    commodityId: string,
    today: string,
  ): Promise<CurrentPrice | null> {
    return (await this.lookup(executor, commodityId, today)).price;
  }
}

/** What an alert keeps of the price, so its figure can be checked later. */
export function priceUsed(price: CurrentPrice): PriceUsed {
  return {
    koboPerTonne: price.koboPerTonne,
    amountMinor: price.amountMinor,
    currency: price.currency,
    observedOn: price.observedOn,
    sourceName: price.sourceName,
    origin: price.origin,
    rate: price.rate && {
      nairaPerUnit: price.rate.nairaPerUnit,
      observedOn: price.rate.observedOn,
      sourceName: price.rate.sourceName,
    },
  };
}
