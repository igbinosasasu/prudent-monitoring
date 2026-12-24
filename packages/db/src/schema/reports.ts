import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt, id, updatedAt, wholeNumber } from "./columns.js";
import { reportStatus } from "./enums.js";
import { milestones, transactions } from "./transactions.js";

export const monitoringReports = pgTable(
  "monitoring_reports",
  {
    id: id(),
    transactionId: uuid()
      .notNull()
      .references(() => transactions.id, { onDelete: "restrict" }),
    title: text().notNull(),
    visitedOn: date({ mode: "string" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("monitoring_reports_transaction_id_idx").on(t.transactionId)],
);

// A report's findings live in versions. Publishing a correction supersedes the
// old version instead of editing it, which is the traceable amendment history
// the brief asks for.
export const reportVersions = pgTable(
  "report_versions",
  {
    id: id(),
    reportId: uuid()
      .notNull()
      .references(() => monitoringReports.id, { onDelete: "restrict" }),
    version: integer().notNull(),
    status: reportStatus().notNull().default("draft"),
    findings: text().notNull(),
    procuredVolumeKg: wholeNumber().notNull(),
    soldVolumeKg: wholeNumber().notNull(),
    amendmentReason: text(),
    // Why a verifier sent the version back; kept until it is submitted again.
    returnNote: text(),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    verifierId: text().references(() => user.id, { onDelete: "restrict" }),
    verifiedAt: timestamp({ withTimezone: true }),
    publishedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("report_versions_report_version_unique").on(t.reportId, t.version),
    uniqueIndex("report_versions_one_published")
      .on(t.reportId)
      .where(sql`${t.status} = 'published'`),
    uniqueIndex("report_versions_one_unfinished")
      .on(t.reportId)
      .where(sql`${t.status} in ('draft', 'in_review', 'verified')`),
    check("report_versions_version_positive", sql`${t.version} >= 1`),
    check(
      "report_versions_volumes_not_negative",
      sql`${t.procuredVolumeKg} >= 0 and ${t.soldVolumeKg} >= 0`,
    ),
    check(
      "report_versions_sold_within_procured",
      sql`${t.soldVolumeKg} <= ${t.procuredVolumeKg}`,
    ),
    check(
      "report_versions_amendment_reason",
      sql`case when ${t.version} = 1 then ${t.amendmentReason} is null
        else length(trim(coalesce(${t.amendmentReason}, ''))) > 0 end`,
    ),
    check(
      "report_versions_verifier_not_author",
      sql`${t.verifierId} <> ${t.authorId}`,
    ),
    check(
      "report_versions_status_fields",
      sql`case ${t.status}
        when 'draft' then ${t.verifierId} is null and ${t.verifiedAt} is null and ${t.publishedAt} is null
        when 'in_review' then ${t.verifierId} is null and ${t.verifiedAt} is null and ${t.publishedAt} is null
        when 'verified' then ${t.verifierId} is not null and ${t.verifiedAt} is not null and ${t.publishedAt} is null
        else ${t.verifierId} is not null and ${t.verifiedAt} is not null and ${t.publishedAt} is not null
      end`,
    ),
  ],
);

export const reportMilestones = pgTable(
  "report_milestones",
  {
    id: id(),
    reportVersionId: uuid()
      .notNull()
      .references(() => reportVersions.id, { onDelete: "restrict" }),
    milestoneId: uuid()
      .notNull()
      .references(() => milestones.id, { onDelete: "restrict" }),
    completedOn: date({ mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("report_milestones_version_milestone_unique").on(
      t.reportVersionId,
      t.milestoneId,
    ),
    index("report_milestones_milestone_id_idx").on(t.milestoneId),
  ],
);

export const evidence = pgTable(
  "evidence",
  {
    id: id(),
    reportVersionId: uuid()
      .notNull()
      .references(() => reportVersions.id, { onDelete: "restrict" }),
    fileName: text().notNull(),
    contentType: text().notNull(),
    sizeBytes: wholeNumber().notNull(),
    // An amendment copies the earlier version's evidence rows, so one stored
    // file can back several versions; within a version it appears once.
    storageKey: text().notNull(),
    sha256: text().notNull(),
    uploadedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("evidence_report_version_id_idx").on(t.reportVersionId),
    unique("evidence_version_storage_key_unique").on(
      t.reportVersionId,
      t.storageKey,
    ),
    index("evidence_storage_key_idx").on(t.storageKey),
    check("evidence_size_positive", sql`${t.sizeBytes} > 0`),
    check("evidence_sha256_format", sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
  ],
);
