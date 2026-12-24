import { REPORT_STATUSES, RISK_ALERT_KINDS } from "@prudent/domain";
import { pgEnum } from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", [
  "prudent_analyst",
  "prudent_verifier",
  "investor",
  "investee",
]);

export const organisationKind = pgEnum("organisation_kind", [
  "investor",
  "investee",
]);

export const transactionStatus = pgEnum("transaction_status", [
  "active",
  "completed",
  "cancelled",
]);

export const reportStatus = pgEnum("report_status", REPORT_STATUSES);

export const riskAlertKind = pgEnum("risk_alert_kind", RISK_ALERT_KINDS);

export const riskAlertSeverity = pgEnum("risk_alert_severity", [
  "warning",
  "critical",
]);

export const riskAlertStatus = pgEnum("risk_alert_status", [
  "open",
  "resolved",
]);

export const responsibleParty = pgEnum("responsible_party", [
  "investor",
  "investee",
  "prudent",
]);

export const recommendationStatus = pgEnum("recommendation_status", [
  "open",
  "completed",
]);

export const priceOrigin = pgEnum("price_origin", [
  "live",
  "recorded",
  "simulated",
]);
