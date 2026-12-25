import { formatNaira } from "@prudent/ui/lib/money";
import type { ActivityEntry } from "./portfolio-queries";

const ALERT_KINDS: Record<string, string> = {
  procurement_shortfall: "procurement behind plan",
  low_stock_cover: "low stock cover",
  milestone_overdue: "a milestone overdue",
  price_below_plan: "the price below plan",
};

function text(details: Record<string, unknown>, key: string): string | null {
  const value = details[key];
  return typeof value === "string" ? value : null;
}

function amount(details: Record<string, unknown>, key: string): string {
  const value = details[key];
  return typeof value === "number" ? formatNaira(value, "detail") : "an amount";
}

function alertKind(details: Record<string, unknown>): string {
  const inputs = details.inputs;
  const kind =
    text(details, "kind") ??
    (typeof inputs === "object" && inputs !== null && "kind" in inputs
      ? String(inputs.kind)
      : "");
  return ALERT_KINDS[kind] ?? "a broken rule";
}

/** One audit event as a sentence a reviewer can read without the code. */
export function activitySentence(entry: ActivityEntry): string {
  const who = entry.actor ?? "Prudent";
  const { details } = entry;
  switch (entry.action) {
    case "transaction.created":
      return `${who} created the transaction.`;
    case "transaction.updated":
      return `${who} changed the transaction's terms.`;
    case "report.created":
      return `${who} started a monitoring report.`;
    case "report.draft_updated":
      return `${who} edited a draft report.`;
    case "report.submitted":
      return `${who} submitted a report for verification.`;
    case "report.verified":
      return `${who} verified a report.`;
    case "report.sent_back":
      return `${who} sent a report back to its author.`;
    case "report.published":
      return `${who} published a report.`;
    case "report.amendment_started":
      return `${who} started an amendment to a published report.`;
    case "evidence.added":
      return `${who} added evidence${text(details, "fileName") ? `: ${text(details, "fileName")}` : ""}.`;
    case "evidence.removed":
      return `${who} removed evidence from a draft report.`;
    case "risk_alert.opened":
      return `An alert opened by itself for ${alertKind(details)}.`;
    case "risk_alert.resolved":
      return `An alert for ${alertKind(details)} resolved by itself.`;
    case "risk_alert.raised":
      return `${who} raised a risk: ${text(details, "title") ?? "a finding"}`;
    case "risk_alert.closed":
      return `${who} closed a risk: ${text(details, "note") ?? "with a note"}`;
    case "recommendation.added":
      return `${who} recommended: ${text(details, "action") ?? "an action"}`;
    case "recommendation.completed":
      return `${who} marked a recommendation completed.`;
    case "repayment.recorded":
      return `${who} recorded a repayment of ${amount(details, "amountKobo")}${text(details, "reference") ? `, reference ${text(details, "reference")}` : ""}.`;
    case "repayment.reversed":
      return `${who} reversed a repayment of ${amount(details, "amountKobo")}: ${text(details, "reason") ?? "no reason given"}`;
    case "investment.closed":
      return `${who} closed an investment with nothing outstanding.`;
    case "organisation.created":
      return `${who} added an organisation.`;
    case "organisation.updated":
      return `${who} updated an organisation's details.`;
    case "market_price.recorded":
      return `${who} recorded a ${text(details, "commodity") ?? "commodity"} price of ${amount(details, "koboPerTonne")} per tonne from ${text(details, "sourceName") ?? "a named source"}.`;
    case "auth.signed_in":
      return `${who} signed in.`;
    case "auth.signed_out":
      return `${who} signed out.`;
    default:
      return `${who}: ${entry.action}.`;
  }
}
