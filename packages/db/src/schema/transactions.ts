import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgSequence,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt, wholeNumber } from "./columns.js";
import { organisationKind, transactionStatus } from "./enums.js";
import { organisations } from "./organisations.js";

export const commodities = pgTable(
  "commodities",
  {
    id: id(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    priceSource: text().notNull(),
    externalId: text(),
    staleAfterDays: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "commodities_stale_after_days_positive",
      sql`${t.staleAfterDays} > 0`,
    ),
  ],
);

// Numbers references in creation order. A sequence hands each caller its own
// number even when two people create at the same moment; a number taken by a
// creation that then fails is skipped, so gaps are expected.
export const transactionReferenceSequence = pgSequence(
  "transaction_reference_seq",
);

export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    // PRU-0001 and up, from next_transaction_reference() in migration 0002.
    reference: text()
      .notNull()
      .unique()
      .default(sql`next_transaction_reference()`),
    investeeId: uuid().notNull(),
    // Always 'investee'; it exists so the foreign key below can check the kind.
    investeeKind: organisationKind().notNull().default("investee"),
    commodityId: uuid()
      .notNull()
      .references(() => commodities.id, { onDelete: "restrict" }),
    title: text().notNull(),
    activity: text().notNull(),
    location: text().notNull(),
    plannedVolumeKg: wholeNumber().notNull(),
    procurementPriceKobo: wholeNumber(),
    projectedSalePriceKobo: wholeNumber(),
    shortfallThresholdBps: integer().notNull(),
    startsOn: date({ mode: "string" }).notNull(),
    endsOn: date({ mode: "string" }).notNull(),
    status: transactionStatus().notNull().default("active"),
    // Set in the same database transaction that closes the last investment.
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "transactions_investee_fk",
      columns: [t.investeeId, t.investeeKind],
      foreignColumns: [organisations.id, organisations.kind],
    }).onDelete("restrict"),
    index("transactions_investee_id_idx").on(t.investeeId),
    check("transactions_investee_kind", sql`${t.investeeKind} = 'investee'`),
    check(
      "transactions_planned_volume_positive",
      sql`${t.plannedVolumeKg} > 0`,
    ),
    check(
      "transactions_procurement_price_positive",
      sql`${t.procurementPriceKobo} > 0`,
    ),
    check(
      "transactions_projected_sale_price_positive",
      sql`${t.projectedSalePriceKobo} > 0`,
    ),
    check(
      "transactions_shortfall_threshold_range",
      sql`${t.shortfallThresholdBps} between 1 and 10000`,
    ),
    check("transactions_dates_in_order", sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      "transactions_completed_at_matches_status",
      sql`(${t.status} = 'completed') = (${t.completedAt} is not null)`,
    ),
  ],
);

export const investments = pgTable(
  "investments",
  {
    id: id(),
    transactionId: uuid()
      .notNull()
      .references(() => transactions.id, { onDelete: "restrict" }),
    investorId: uuid().notNull(),
    // Always 'investor'; it exists so the foreign key below can check the kind.
    investorKind: organisationKind().notNull().default("investor"),
    principalKobo: wholeNumber().notNull(),
    principalDueOn: date({ mode: "string" }).notNull(),
    contractStartsOn: date({ mode: "string" }).notNull(),
    contractEndsOn: date({ mode: "string" }).notNull(),
    closedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "investments_investor_fk",
      columns: [t.investorId, t.investorKind],
      foreignColumns: [organisations.id, organisations.kind],
    }).onDelete("restrict"),
    unique("investments_transaction_investor_unique").on(
      t.transactionId,
      t.investorId,
    ),
    index("investments_investor_id_idx").on(t.investorId),
    check("investments_investor_kind", sql`${t.investorKind} = 'investor'`),
    check("investments_principal_positive", sql`${t.principalKobo} > 0`),
    check(
      "investments_contract_dates_in_order",
      sql`${t.contractEndsOn} >= ${t.contractStartsOn}`,
    ),
  ],
);

export const milestones = pgTable(
  "milestones",
  {
    id: id(),
    transactionId: uuid()
      .notNull()
      .references(() => transactions.id, { onDelete: "restrict" }),
    title: text().notNull(),
    dueOn: date({ mode: "string" }).notNull(),
    position: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("milestones_transaction_position_unique").on(
      t.transactionId,
      t.position,
    ),
    check("milestones_position_positive", sql`${t.position} >= 1`),
  ],
);
