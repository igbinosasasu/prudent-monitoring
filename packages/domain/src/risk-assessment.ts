import { milestoneState } from "./milestones.js";
import {
  procurementShortfallAlertFires,
  unsoldVolumeKg,
} from "./procurement.js";
import { priceBelowPlan } from "./deal-insight.js";
import type { PriceUsed, RuleAlertDetails } from "./risk-alerts.js";
import { stockCover } from "./stock-cover.js";
import { toBig } from "./whole-numbers.js";

export type AlertSeverity = "warning" | "critical";

export interface RiskInput {
  plannedVolumeKg: number;
  thresholdBps: number;
  procurementKoboPerTonne: number | null;
  projectedSaleKoboPerTonne: number | null;
  /** The current published report by visit date, or null if none. */
  report: { procuredVolumeKg: number; soldVolumeKg: number } | null;
  /** The current price in naira, or null if none can be worked out. */
  price: PriceUsed | null;
  outstandingPrincipalKobo: number;
  milestones: readonly {
    id: string;
    title: string;
    dueOn: string;
    completedOn: string | null;
  }[];
  /** YYYY-MM-DD in Lagos. */
  today: string;
}

/**
 * Every rule that is breached right now, with the numbers that breach it. The
 * caller opens an alert for each one not yet open, refreshes those already
 * open, and resolves any open alert no longer listed.
 */
export function riskBreaches(input: RiskInput): RuleAlertDetails[] {
  const breaches: RuleAlertDetails[] = [];
  const { report, price } = input;

  if (
    report &&
    procurementShortfallAlertFires(
      input.plannedVolumeKg,
      report.procuredVolumeKg,
      input.thresholdBps,
    )
  ) {
    breaches.push({
      kind: "procurement_shortfall",
      plannedVolumeKg: input.plannedVolumeKg,
      procuredVolumeKg: report.procuredVolumeKg,
      thresholdBps: input.thresholdBps,
    });
  }

  if (report && price) {
    const unsold = unsoldVolumeKg(report.procuredVolumeKg, report.soldVolumeKg);
    const cover = stockCover({
      hasPublishedReport: true,
      unsoldVolumeKg: unsold,
      priceKoboPerTonne: price.koboPerTonne,
      outstandingPrincipalKobo: input.outstandingPrincipalKobo,
    });
    if (cover.known && cover.low) {
      breaches.push({
        kind: "low_stock_cover",
        unsoldVolumeKg: unsold,
        outstandingPrincipalKobo: input.outstandingPrincipalKobo,
        price,
      });
    }
  }

  if (
    price &&
    input.projectedSaleKoboPerTonne !== null &&
    priceBelowPlan(price.koboPerTonne, input.projectedSaleKoboPerTonne)
  ) {
    breaches.push({
      kind: "price_below_plan",
      projectedSaleKoboPerTonne: input.projectedSaleKoboPerTonne,
      procurementKoboPerTonne: input.procurementKoboPerTonne,
      price,
    });
  }

  for (const milestone of input.milestones) {
    if (
      milestoneState(milestone.dueOn, milestone.completedOn, input.today) ===
      "overdue"
    ) {
      breaches.push({
        kind: "milestone_overdue",
        milestoneId: milestone.id,
        title: milestone.title,
        dueOn: milestone.dueOn,
      });
    }
  }
  return breaches;
}

/**
 * Low cover means the stock no longer repays what is owed, so it is always
 * critical. A shortfall is critical once it reaches twice its threshold. A
 * price below plan is critical once it is also below the procurement price.
 */
export function alertSeverity(details: RuleAlertDetails): AlertSeverity {
  switch (details.kind) {
    case "low_stock_cover":
      return "critical";
    case "procurement_shortfall": {
      const planned = toBig(details.plannedVolumeKg);
      const shortfall = planned - toBig(details.procuredVolumeKg);
      return shortfall * 10_000n >= 2n * toBig(details.thresholdBps) * planned
        ? "critical"
        : "warning";
    }
    case "milestone_overdue":
      return "warning";
    case "price_below_plan":
      return details.procurementKoboPerTonne !== null &&
        details.price.koboPerTonne < details.procurementKoboPerTonne
        ? "critical"
        : "warning";
  }
}

/** Two alerts are the same breach when their keys match. */
export function breachKey(details: RuleAlertDetails): string {
  return details.kind === "milestone_overdue"
    ? `${details.kind}:${details.milestoneId}`
    : details.kind;
}
