import { relations } from "drizzle-orm";
import { organisations } from "./organisations.js";
import {
  commodities,
  investments,
  milestones,
  transactions,
} from "./transactions.js";

// What Drizzle's query builder may follow from one table to another. The
// foreign keys in PostgreSQL already enforce these links; this only names
// them. Only the links a query follows are declared, so a new one is added
// with the first query that needs it.

export const transactionsRelations = relations(
  transactions,
  ({ one, many }) => ({
    commodity: one(commodities, {
      fields: [transactions.commodityId],
      references: [commodities.id],
    }),
    investments: many(investments),
    milestones: many(milestones),
  }),
);

export const commoditiesRelations = relations(commodities, ({ many }) => ({
  transactions: many(transactions),
}));

export const investmentsRelations = relations(investments, ({ one }) => ({
  transaction: one(transactions, {
    fields: [investments.transactionId],
    references: [transactions.id],
  }),
  investor: one(organisations, {
    fields: [investments.investorId],
    references: [organisations.id],
  }),
}));

export const milestonesRelations = relations(milestones, ({ one }) => ({
  transaction: one(transactions, {
    fields: [milestones.transactionId],
    references: [transactions.id],
  }),
}));

export const organisationsRelations = relations(organisations, ({ many }) => ({
  investments: many(investments),
}));
