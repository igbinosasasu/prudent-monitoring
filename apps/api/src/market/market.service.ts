import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { DatabaseExecutor } from "@prudent/db";
import { isCalendarDate, lagosToday } from "@prudent/domain";
import { PRICE_PROVIDERS } from "@prudent/market-data";
import type { AccessScope } from "../access/access-scope";
import type { PrudentScope } from "../access/access.decorators";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import { InvalidFieldsException } from "../http/invalid-fields";
import { RisksService } from "../risks/risks.service";
import { MarketRefresh } from "./market-refresh";
import type {
  CommodityPrices,
  RecordPriceInput,
  RefreshResult,
} from "./market.types";
import { MarketRepository } from "./market.repository";
import { PriceReader } from "./price-reader";

type CommodityRow = NonNullable<
  Awaited<ReturnType<MarketRepository["commodity"]>>
>;

@Injectable()
export class MarketService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly market: MarketRepository,
    private readonly prices: PriceReader,
    private readonly refresh: MarketRefresh,
    private readonly risks: RisksService,
    private readonly audit: AuditService,
  ) {}

  /** Every commodity the person may see, with its price and history. */
  async list(scope: AccessScope): Promise<CommodityPrices[]> {
    const { db } = this.connection;
    const rows = await this.market.visibleCommodities(db, scope);
    return this.views(db, rows);
  }

  refreshNow(): Promise<RefreshResult> {
    return this.refresh.run(true);
  }

  /**
   * A price Prudent has gathered itself, for a commodity no outside source
   * prices. Never edited: a correction is a newer price.
   */
  async record(
    scope: PrudentScope,
    commodityId: string,
    input: RecordPriceInput,
  ): Promise<CommodityPrices> {
    const { db } = this.connection;
    const commodity = await db.transaction(async (executor) => {
      const found = await this.market.commodity(executor, commodityId);
      if (!found) throw new NotFoundException("Commodity not found.");
      if (PRICE_PROVIDERS[found.priceSource]) {
        throw new ConflictException(
          `${found.name} is priced by an outside source, so its price cannot be recorded by hand.`,
        );
      }
      if (!isCalendarDate(input.observedOn)) {
        throw new InvalidFieldsException([
          { path: "observedOn", message: "Enter a real date." },
        ]);
      }
      if (input.observedOn > lagosToday(new Date())) {
        throw new InvalidFieldsException([
          {
            path: "observedOn",
            message: "The price date cannot be in the future.",
          },
        ]);
      }
      const row = {
        commodityId,
        observedOn: input.observedOn,
        sourceName: input.sourceName.trim(),
      };
      if (await this.market.hasPrice(executor, row)) {
        throw new ConflictException(
          `A price from ${row.sourceName} on this date is already recorded. Use another date or source.`,
        );
      }
      const id = await this.market.addPrice(executor, {
        ...row,
        amountMinor: input.koboPerTonne,
        currency: "NGN",
        origin: "recorded",
        sourceUrl: input.sourceUrl,
        fetchedAt: new Date(),
      });
      await this.audit.record(executor, {
        actorId: scope.userId,
        action: "market_price.recorded",
        entityType: "market_price",
        entityId: id,
        details: { commodity: found.name, ...input },
      });
      return found;
    });
    // After the price is committed, so each check sees it.
    await this.risks.evaluateActive(db, [commodityId]);
    const [view] = await this.views(db, [commodity]);
    if (!view) throw new Error("Price view missing");
    return view;
  }

  private async views(
    executor: DatabaseExecutor,
    rows: readonly CommodityRow[],
  ): Promise<CommodityPrices[]> {
    const today = lagosToday(new Date());
    const history = await this.market.history(
      executor,
      rows.map((row) => row.id),
    );
    const views: CommodityPrices[] = [];
    for (const row of rows) {
      const provider = PRICE_PROVIDERS[row.priceSource];
      const lookup = await this.prices.lookup(executor, row.id, today);
      views.push({
        commodity: { id: row.id, slug: row.slug, name: row.name },
        feed: provider
          ? { sourceName: provider.sourceName, sourceUrl: provider.sourceUrl }
          : null,
        ...lookup,
        history: history
          .filter((point) => point.commodityId === row.id)
          .map(({ commodityId: _commodity, ...point }) => point),
      });
    }
    return views;
  }
}
