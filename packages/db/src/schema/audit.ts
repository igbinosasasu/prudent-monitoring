import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt, id } from "./columns.js";
import { transactions } from "./transactions.js";

// Append-only: triggers in the migrations refuse UPDATE, DELETE and TRUNCATE,
// so the trail cannot be rewritten even by the application's own account.
export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    // Null for actions the system takes on its own, such as opening an alert.
    actorId: text().references(() => user.id, { onDelete: "restrict" }),
    action: text().notNull(),
    entityType: text().notNull(),
    entityId: text().notNull(),
    transactionId: uuid().references(() => transactions.id, {
      onDelete: "restrict",
    }),
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_events_transaction_id_idx").on(t.transactionId),
    index("audit_events_entity_idx").on(t.entityType, t.entityId),
  ],
);
