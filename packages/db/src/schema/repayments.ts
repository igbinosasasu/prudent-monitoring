import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt, id, wholeNumber } from "./columns.js";
import { investments } from "./transactions.js";

// Append-only: triggers in the migrations refuse UPDATE, DELETE and TRUNCATE.
// A mistake is corrected by a reversal row, so the ledger keeps both.
export const repayments = pgTable(
  "repayments",
  {
    id: id(),
    investmentId: uuid()
      .notNull()
      .references(() => investments.id, { onDelete: "restrict" }),
    amountKobo: wholeNumber().notNull(),
    receivedOn: date({ mode: "string" }).notNull(),
    reference: text().notNull(),
    recordedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    reversesId: uuid().unique("repayments_reverses_id_unique"),
    // Why a reversal was needed; a repayment has none.
    reason: text(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "repayments_reverses_fk",
      columns: [t.reversesId],
      foreignColumns: [t.id],
    }).onDelete("restrict"),
    index("repayments_investment_id_idx").on(t.investmentId),
    check("repayments_amount_positive", sql`${t.amountKobo} > 0`),
    check("repayments_not_self_reversal", sql`${t.reversesId} <> ${t.id}`),
    check(
      "repayments_reason_on_reversal",
      sql`case when ${t.reversesId} is null then ${t.reason} is null
        else length(trim(coalesce(${t.reason}, ''))) > 0 end`,
    ),
  ],
);
