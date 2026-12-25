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
    // Set only on a risk a verifier raised by hand, which no rule can see.
    raisedBy: text().references(() => user.id, { onDelete: "restrict" }),
    title: text(),
    finding: text(),
    // A rule never closes a manual risk; a verifier does, with a note.
    closedBy: text().references(() => user.id, { onDelete: "restrict" }),
    closeNote: text(),
    // Serves as the creation time: an alert is created when it opens.
    openedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp({ withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Re-running the checks after every publish must not stack duplicate
    // alerts; the open one is updated or resolved instead.
    // Overdue milestones are told apart by milestone, so two can be open at
    // once, and each manual risk by its own id, kept in its details. Every
    // other kind keys on the empty string.
    uniqueIndex("risk_alerts_one_open_per_breach")
      .on(
        t.transactionId,
        t.kind,
        sql`coalesce(${t.details} ->> 'milestoneId', ${t.details} ->> 'id', '')`,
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
    // A manual risk says who raised it, what was found and which published
    // report it comes from; a rule alert has none of the manual columns.
    check(
      "risk_alerts_manual_has_finding",
      sql`(${t.kind}::text = 'manual') = (${t.raisedBy} is not null)
        and (${t.raisedBy} is null) = (${t.title} is null)
        and (${t.raisedBy} is null) = (${t.finding} is null)
        and (${t.raisedBy} is null or ${t.reportVersionId} is not null)`,
    ),
    // Closed by a person exactly when a manual risk is resolved.
    check(
      "risk_alerts_manual_closed_with_note",
      sql`(${t.closedBy} is null) = (${t.closeNote} is null)
        and (${t.closedBy} is not null) = (${t.kind}::text = 'manual' and ${t.status} = 'resolved')`,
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
