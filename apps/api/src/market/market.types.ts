import type { tags } from "typia";

export type PriceOrigin = "live" | "recorded" | "simulated";

export interface ExchangeRateView {
  /** Naira per one unit of the price's currency, as stored. */
  nairaPerUnit: string;
  /** YYYY-MM-DD: the day the source last updated the rate. */
  observedOn: string;
  /** When the rate was last fetched. */
  fetchedAt: string;
  sourceName: string;
  sourceUrl: string;
}

/** A commodity's current price in naira, with where it came from and how old it is. */
export interface CurrentPrice {
  koboPerTonne: number;
  /** The source's own figure: minor units of `currency` per tonne. */
  amountMinor: number;
  currency: string;
  /** YYYY-MM-DD: the day the price is for. */
  observedOn: string;
  origin: PriceOrigin;
  sourceName: string;
  sourceUrl: string | null;
  /** When the price was last fetched or recorded. */
  fetchedAt: string;
  /** Null for a price already in naira. */
  rate: ExchangeRateView | null;
  /** Days from the price date to today in Lagos. */
  ageDays: number;
  staleAfterDays: number;
  /** True when the price, or the rate it needs, is older than staleAfterDays. */
  outOfDate: boolean;
}

export interface PricePoint {
  /** YYYY-MM-DD */
  observedOn: string;
  amountMinor: number;
  currency: string;
  origin: PriceOrigin;
  sourceName: string;
}

export interface CommodityPrices {
  commodity: { id: string; slug: string; name: string };
  /** The outside source that prices it; null when Prudent records the price. */
  feed: { sourceName: string; sourceUrl: string } | null;
  price: CurrentPrice | null;
  /** Why there is no price: none stored, or no exchange rate to convert it. */
  missing: "no_price" | "no_rate" | null;
  /** Every stored price, oldest first. */
  history: PricePoint[];
}

export interface RefreshOutcome {
  /** What was fetched: a commodity's name, or a currency pair. */
  subject: string;
  sourceName: string;
  status: "updated" | "unchanged" | "failed";
  /** Why it failed; null otherwise. */
  problem: string | null;
}

export interface RefreshResult {
  /** False when another refresh was already running, so this one did nothing. */
  ran: boolean;
  outcomes: RefreshOutcome[];
}

export interface RecordPriceInput {
  /** Naira per tonne, in kobo. */
  koboPerTonne: number & tags.Type<"int64"> & tags.Minimum<1>;
  /** YYYY-MM-DD, today or earlier. */
  observedOn: string & tags.Format<"date">;
  sourceName: string & tags.MinLength<1> & tags.MaxLength<200>;
  /** An https link to where the price was published, if there is one. */
  sourceUrl:
    | (string &
        tags.Format<"uri"> &
        tags.Pattern<"^https://"> &
        tags.MaxLength<2000>)
    | null;
}
