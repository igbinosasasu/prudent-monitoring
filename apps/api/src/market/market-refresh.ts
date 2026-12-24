import { Injectable, Logger } from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import {
  exchangeRateProvider,
  PRICE_PROVIDERS,
  SourceFailure,
} from "@prudent/market-data";
import { runAlone } from "../advisory-lock";
import { DatabaseConnection } from "../database.connection";
import { RisksService } from "../risks/risks.service";
import type { RefreshOutcome, RefreshResult } from "./market.types";
import { MarketRepository } from "./market.repository";

// Any fixed number works; it only has to be the same in every API instance.
const MARKET_REFRESH_LOCK = 7_301_002;
const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_MONTHS = 36;

/** The first day of the month `HISTORY_MONTHS` months before today's. */
function historyStart(now: Date): string {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - HISTORY_MONTHS, 1),
  );
  return start.toISOString().slice(0, 10);
}

function problemOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Fetches each outside price and the rates they need, stores what changed and
 * re-checks the risks of the transactions it affects. A failure is logged and
 * reported, and the last stored figure stays in use.
 */
@Injectable()
export class MarketRefresh {
  private readonly logger = new Logger(MarketRefresh.name);

  constructor(
    private readonly connection: DatabaseConnection,
    private readonly market: MarketRepository,
    private readonly risks: RisksService,
  ) {}

  /**
   * With `force` false, fetches only what was last fetched more than a day
   * ago: the sources publish monthly and daily, so more often finds nothing.
   */
  async run(force: boolean): Promise<RefreshResult> {
    const outcomes = await runAlone(
      this.connection.db,
      MARKET_REFRESH_LOCK,
      (tx) => this.refresh(tx, force),
    );
    return outcomes === null
      ? { ran: false, outcomes: [] }
      : { ran: true, outcomes };
  }

  private async refresh(
    tx: DatabaseExecutor,
    force: boolean,
  ): Promise<RefreshOutcome[]> {
    const { db } = this.connection;
    const now = new Date();
    const due = (last: Date | null) =>
      force || last === null || now.getTime() - last.getTime() > DAY_MS;
    const outcomes: RefreshOutcome[] = [];
    const changed = new Set<string>();

    for (const commodity of await this.market.fedCommodities(tx)) {
      const provider = PRICE_PROVIDERS[commodity.priceSource];
      if (!provider || !commodity.externalId) continue;
      const source = { name: provider.sourceName, url: provider.sourceUrl };
      if (
        !due(await this.market.lastPriceFetch(tx, commodity.id, source.name))
      ) {
        continue;
      }
      try {
        const prices = await provider.fetchHistory(
          commodity.externalId,
          historyStart(now),
        );
        const updated = await this.market.savePrices(
          db,
          commodity.id,
          source,
          prices,
          new Date(),
        );
        if (updated) changed.add(commodity.id);
        outcomes.push({
          subject: commodity.name,
          sourceName: source.name,
          status: updated ? "updated" : "unchanged",
          problem: null,
        });
      } catch (error) {
        outcomes.push(this.failed(commodity.name, source.name, error));
      }
    }

    for (const [currency, commodityIds] of await this.market.foreignCurrencies(
      tx,
    )) {
      const subject = `${currency} to NGN`;
      if (!due(await this.market.lastRateFetch(tx, currency, "NGN"))) continue;
      try {
        const rate = await exchangeRateProvider.fetchRate(currency, "NGN");
        const updated = await this.market.saveRate(db, rate, new Date());
        if (updated) for (const id of commodityIds) changed.add(id);
        outcomes.push({
          subject,
          sourceName: rate.sourceName,
          status: updated ? "updated" : "unchanged",
          problem: null,
        });
      } catch (error) {
        outcomes.push(this.failed(subject, "ExchangeRate-API", error));
      }
    }

    // A new price or rate can lower or raise cover, which opens or resolves
    // a low-cover alert.
    if (changed.size > 0) await this.risks.evaluateActive(tx, [...changed]);
    return outcomes;
  }

  private failed(
    subject: string,
    sourceName: string,
    error: unknown,
  ): RefreshOutcome {
    // A source failure is expected now and then; anything else is a bug.
    if (error instanceof SourceFailure) {
      this.logger.warn(`Price refresh for ${subject} failed: ${error.message}`);
    } else {
      this.logger.error(
        `Price refresh for ${subject} failed: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
    return { subject, sourceName, status: "failed", problem: problemOf(error) };
  }
}
