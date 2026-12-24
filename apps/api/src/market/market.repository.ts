import { Injectable } from "@nestjs/common";
import {
  commodities,
  exchangeRates,
  marketPrices,
  transactions,
  type DatabaseExecutor,
} from "@prudent/db";
import { rateText } from "@prudent/domain";
import type { ExchangeRate, PriceObservation } from "@prudent/market-data";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  max,
  ne,
  sql,
} from "drizzle-orm";
import { visibleTransactions, type AccessScope } from "../access/access-scope";

const commodityColumns = {
  id: commodities.id,
  slug: commodities.slug,
  name: commodities.name,
  priceSource: commodities.priceSource,
  externalId: commodities.externalId,
  staleAfterDays: commodities.staleAfterDays,
};

@Injectable()
export class MarketRepository {
  async latestPrice(executor: DatabaseExecutor, commodityId: string) {
    const [row] = await executor
      .select({
        amountMinor: marketPrices.amountMinor,
        currency: marketPrices.currency,
        observedOn: marketPrices.observedOn,
        origin: marketPrices.origin,
        sourceName: marketPrices.sourceName,
        sourceUrl: marketPrices.sourceUrl,
        fetchedAt: marketPrices.fetchedAt,
        staleAfterDays: commodities.staleAfterDays,
      })
      .from(marketPrices)
      .innerJoin(commodities, eq(commodities.id, marketPrices.commodityId))
      .where(eq(marketPrices.commodityId, commodityId))
      .orderBy(desc(marketPrices.observedOn), desc(marketPrices.fetchedAt))
      .limit(1);
    return row ?? null;
  }

  async latestRate(executor: DatabaseExecutor, base: string, quote: string) {
    const [row] = await executor
      .select({
        rate: exchangeRates.rate,
        observedOn: exchangeRates.observedOn,
        fetchedAt: exchangeRates.fetchedAt,
        sourceName: exchangeRates.sourceName,
        sourceUrl: exchangeRates.sourceUrl,
      })
      .from(exchangeRates)
      .where(and(eq(exchangeRates.base, base), eq(exchangeRates.quote, quote)))
      .orderBy(desc(exchangeRates.observedOn), desc(exchangeRates.fetchedAt))
      .limit(1);
    return row ?? null;
  }

  /** Prudent sees every commodity; others only those in their transactions. */
  visibleCommodities(executor: DatabaseExecutor, scope: AccessScope) {
    return executor
      .select(commodityColumns)
      .from(commodities)
      .where(
        scope.party === "prudent"
          ? undefined
          : inArray(
              commodities.id,
              executor
                .select({ id: transactions.commodityId })
                .from(transactions)
                .where(visibleTransactions(scope)),
            ),
      )
      .orderBy(asc(commodities.name));
  }

  async commodity(executor: DatabaseExecutor, id: string) {
    const [row] = await executor
      .select(commodityColumns)
      .from(commodities)
      .where(eq(commodities.id, id));
    return row ?? null;
  }

  /** Commodities an outside source prices: those with a series to ask for. */
  fedCommodities(executor: DatabaseExecutor) {
    return executor
      .select(commodityColumns)
      .from(commodities)
      .where(isNotNull(commodities.externalId))
      .orderBy(asc(commodities.name));
  }

  history(executor: DatabaseExecutor, commodityIds: readonly string[]) {
    if (commodityIds.length === 0) return Promise.resolve([]);
    return executor
      .select({
        commodityId: marketPrices.commodityId,
        observedOn: marketPrices.observedOn,
        amountMinor: marketPrices.amountMinor,
        currency: marketPrices.currency,
        origin: marketPrices.origin,
        sourceName: marketPrices.sourceName,
      })
      .from(marketPrices)
      .where(inArray(marketPrices.commodityId, [...commodityIds]))
      .orderBy(asc(marketPrices.observedOn), asc(marketPrices.fetchedAt));
  }

  async lastPriceFetch(
    executor: DatabaseExecutor,
    commodityId: string,
    sourceName: string,
  ): Promise<Date | null> {
    const [row] = await executor
      .select({ at: max(marketPrices.fetchedAt) })
      .from(marketPrices)
      .where(
        and(
          eq(marketPrices.commodityId, commodityId),
          eq(marketPrices.sourceName, sourceName),
        ),
      );
    return row?.at ?? null;
  }

  async lastRateFetch(
    executor: DatabaseExecutor,
    base: string,
    quote: string,
  ): Promise<Date | null> {
    const [row] = await executor
      .select({ at: max(exchangeRates.fetchedAt) })
      .from(exchangeRates)
      .where(and(eq(exchangeRates.base, base), eq(exchangeRates.quote, quote)));
    return row?.at ?? null;
  }

  /** Each currency other than naira that some commodity is priced in. */
  async foreignCurrencies(executor: DatabaseExecutor) {
    const rows = await executor
      .selectDistinct({
        currency: marketPrices.currency,
        commodityId: marketPrices.commodityId,
      })
      .from(marketPrices)
      .where(ne(marketPrices.currency, "NGN"));
    const byCurrency = new Map<string, string[]>();
    for (const { currency, commodityId } of rows) {
      byCurrency.set(currency, [
        ...(byCurrency.get(currency) ?? []),
        commodityId,
      ]);
    }
    return byCurrency;
  }

  /**
   * Stores a source's figures, overwriting a month the source has revised and
   * marking every figure as fetched now. True when a figure is new or changed.
   */
  async savePrices(
    executor: DatabaseExecutor,
    commodityId: string,
    source: { name: string; url: string },
    observations: readonly PriceObservation[],
    fetchedAt: Date,
  ): Promise<boolean> {
    const before = new Map(
      (
        await executor
          .select({
            observedOn: marketPrices.observedOn,
            amountMinor: marketPrices.amountMinor,
            currency: marketPrices.currency,
          })
          .from(marketPrices)
          .where(
            and(
              eq(marketPrices.commodityId, commodityId),
              eq(marketPrices.sourceName, source.name),
            ),
          )
      ).map((row) => [row.observedOn, row]),
    );
    await executor
      .insert(marketPrices)
      .values(
        observations.map((observation) => ({
          commodityId,
          ...observation,
          origin: "live" as const,
          sourceName: source.name,
          sourceUrl: source.url,
          fetchedAt,
        })),
      )
      .onConflictDoUpdate({
        target: [
          marketPrices.commodityId,
          marketPrices.observedOn,
          marketPrices.sourceName,
        ],
        set: {
          amountMinor: sql`excluded.amount_minor`,
          currency: sql`excluded.currency`,
          fetchedAt: sql`excluded.fetched_at`,
        },
      });
    return observations.some((observation) => {
      const stored = before.get(observation.observedOn);
      return (
        stored?.amountMinor !== observation.amountMinor ||
        stored.currency !== observation.currency
      );
    });
  }

  /** Stores a rate, or marks the same day's rate as fetched again. True when it changed. */
  async saveRate(
    executor: DatabaseExecutor,
    rate: ExchangeRate,
    fetchedAt: Date,
  ): Promise<boolean> {
    const before = await this.latestRate(executor, rate.base, rate.quote);
    await executor
      .insert(exchangeRates)
      .values({ ...rate, fetchedAt })
      .onConflictDoUpdate({
        target: [
          exchangeRates.base,
          exchangeRates.quote,
          exchangeRates.observedOn,
          exchangeRates.sourceName,
        ],
        set: {
          rate: sql`excluded.rate`,
          sourceUrl: sql`excluded.source_url`,
          fetchedAt: sql`excluded.fetched_at`,
        },
      });
    // Postgres hands back "1365.50000000"; both sides are compared trimmed.
    return (
      !before ||
      before.observedOn !== rate.observedOn ||
      rateText(before.rate) !== rate.rate
    );
  }

  async hasPrice(
    executor: DatabaseExecutor,
    row: { commodityId: string; observedOn: string; sourceName: string },
  ): Promise<boolean> {
    const found = await executor
      .select({ id: marketPrices.id })
      .from(marketPrices)
      .where(
        and(
          eq(marketPrices.commodityId, row.commodityId),
          eq(marketPrices.observedOn, row.observedOn),
          eq(marketPrices.sourceName, row.sourceName),
        ),
      )
      .limit(1);
    return found.length > 0;
  }

  async addPrice(
    executor: DatabaseExecutor,
    row: typeof marketPrices.$inferInsert,
  ): Promise<string> {
    const [created] = await executor
      .insert(marketPrices)
      .values(row)
      .returning({ id: marketPrices.id });
    if (!created) throw new Error("Adding a price returned no row");
    return created.id;
  }
}
