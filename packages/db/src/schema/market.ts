import { sql } from "drizzle-orm";
import {
  char,
  check,
  date,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, wholeNumber } from "./columns.js";
import { priceOrigin } from "./enums.js";
import { commodities } from "./transactions.js";

export const marketPrices = pgTable(
  "market_prices",
  {
    id: id(),
    commodityId: uuid()
      .notNull()
      .references(() => commodities.id, { onDelete: "restrict" }),
    observedOn: date({ mode: "string" }).notNull(),
    // Minor units of `currency` per tonne: cents for USD, kobo for NGN.
    amountMinor: wholeNumber().notNull(),
    currency: char({ length: 3 }).notNull(),
    // The brief requires simulated prices to be labelled, so the origin is
    // stored with every price rather than inferred from the source.
    origin: priceOrigin().notNull(),
    sourceName: text().notNull(),
    sourceUrl: text(),
    fetchedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("market_prices_commodity_date_source_unique").on(
      t.commodityId,
      t.observedOn,
      t.sourceName,
    ),
    check("market_prices_amount_positive", sql`${t.amountMinor} > 0`),
    check("market_prices_currency_code", sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const exchangeRates = pgTable(
  "exchange_rates",
  {
    id: id(),
    base: char({ length: 3 }).notNull(),
    quote: char({ length: 3 }).notNull(),
    // Units of quote per one unit of base. Numeric, not float, so a rate
    // read back is exactly the rate stored.
    rate: numeric({ precision: 20, scale: 8 }).notNull(),
    observedOn: date({ mode: "string" }).notNull(),
    sourceName: text().notNull(),
    sourceUrl: text().notNull(),
    // When the source last confirmed this rate; a refresh moves it forward
    // even when the rate is unchanged, so the age shown is the fetch's.
    fetchedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("exchange_rates_pair_date_source_unique").on(
      t.base,
      t.quote,
      t.observedOn,
      t.sourceName,
    ),
    check("exchange_rates_rate_positive", sql`${t.rate} > 0`),
    check("exchange_rates_different_currencies", sql`${t.base} <> ${t.quote}`),
    check(
      "exchange_rates_currency_codes",
      sql`${t.base} ~ '^[A-Z]{3}$' and ${t.quote} ~ '^[A-Z]{3}$'`,
    ),
  ],
);
