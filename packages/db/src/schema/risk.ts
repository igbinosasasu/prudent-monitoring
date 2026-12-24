import type { RiskAlertDetails } from "@prudent/domain";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt, id, updatedAt } from "./columns.js";
import {
  recommendationStatus,
  responsibleParty,
  riskAlertKind,
  riskAlertSeverity,
  riskAlertStatus,
} from "./enums.js";
import { reportVersions } from "./reports.js";
import { transactions } from "./transactions.js";

export const riskAlerts = pgTable(
  "risk_alerts",
  {
    id: id(),
    transactionId: uuid()
      .notNull()
      .references(() => transactions.id, { onDelete: "restrict" }),
    kind: riskAlertKind().notNull(),
    severity: riskAlertSeverity().notNull(),
    status: riskAlertStatus().notNull().default("open"),
    details: jsonb().$type<RiskAlertDetails>().notNull(),
    reportVersionId: uuid().references(() => reportVersions.id, {
      onDelete: "restrict",
    }),
    // Serves as the creation time: an alert is created when it opens.
    openedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp({ withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Re-running the checks after every publish must not stack duplicate
    // alerts; the open one is updated or resolved instead.
    // Overdue milestones are told apart by milestone, so two can be open at
    // once; every other kind has no milestone and keys on the empty string.
    uniqueIndex("risk_alerts_one_open_per_breach")
      .on(
        t.transactionId,
        t.kind,
        sql`coalesce(${t.details} ->> 'milestoneId', '')`,
      )
      .where(sql`${t.status} = 'open'`),
    index("risk_alerts_transaction_id_idx").on(t.transactionId),
    // The details carry their own kind so TypeScript can narrow them; this
    // keeps that copy equal to the column the partial index uses.
    check(
      "risk_alerts_details_match_kind",
      sql`${t.details} ->> 'kind' = ${t.kind}::text`,
    ),
    check(
      "risk_alerts_resolved_at_matches_status",
      sql`(${t.status} = 'resolved') = (${t.resolvedAt} is not null)`,
    ),
  ],
);

export const recommendations = pgTable(
  "recommendations",
  {
    id: id(),
    alertId: uuid()
      .notNull()
      .references(() => riskAlerts.id, { onDelete: "restrict" }),
    action: text().notNull(),
    responsibleParty: responsibleParty().notNull(),
    dueOn: date({ mode: "string" }).notNull(),
    status: recommendationStatus().notNull().default("open"),
    createdBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    completedAt: timestamp({ withTimezone: true }),
    completedBy: text().references(() => user.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("recommendations_alert_id_idx").on(t.alertId),
    check(
      "recommendations_completion_matches_status",
      sql`(${t.status} = 'completed') = (${t.completedAt} is not null and ${t.completedBy} is not null)
        and (${t.completedAt} is null) = (${t.completedBy} is null)`,
    ),
  ],
);
