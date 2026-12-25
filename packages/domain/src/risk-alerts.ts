export const RISK_ALERT_KINDS = [
  "procurement_shortfall",
  "low_stock_cover",
  "milestone_overdue",
  "price_below_plan",
  "manual",
] as const;

export type RiskAlertKind = (typeof RISK_ALERT_KINDS)[number];

export type PriceOrigin = "live" | "recorded" | "simulated";

/**
 * The price a rule was given, with what it was worked out from: the source's
 * own figure and currency, and the rate used to turn it into naira.
 */
export interface PriceUsed {
  koboPerTonne: number;
  /** Minor units of `currency` per tonne, as the source gave it. */
  amountMinor: number;
  currency: string;
  /** Calendar date of the price, YYYY-MM-DD. */
  observedOn: string;
  sourceName: string;
  origin: PriceOrigin;
  /** Null for a price already in naira. */
  rate: {
    /** Naira per one unit of `currency`, as stored. */
    nairaPerUnit: string;
    /** YYYY-MM-DD */
    observedOn: string;
    sourceName: string;
  } | null;
}

// An alert stores the inputs its rule was given, never a sentence. The screen
// builds the sentence from these numbers, so the two cannot disagree, and
// anyone can check the alert by redoing the sum.
export type RiskAlertDetails =
  | {
      kind: "procurement_shortfall";
      plannedVolumeKg: number;
      procuredVolumeKg: number;
      thresholdBps: number;
    }
  | {
      kind: "low_stock_cover";
      unsoldVolumeKg: number;
      outstandingPrincipalKobo: number;
      price: PriceUsed;
    }
  | {
      kind: "milestone_overdue";
      milestoneId: string;
      title: string;
      /** YYYY-MM-DD. */
      dueOn: string;
    }
  | {
      kind: "price_below_plan";
      projectedSaleKoboPerTonne: number;
      /** Null when no procurement price is agreed; it then cannot be critical. */
      procurementKoboPerTonne: number | null;
      price: PriceUsed;
    }
  // A person raised it from a published report. What they found is kept in
  // the alert's own columns, since no rule produced it. The id is the alert's
  // own, so each manual risk is its own breach.
  | { kind: "manual"; id: string };

/** The alerts a rule raises and resolves; a manual risk is closed by a person. */
export type RuleAlertDetails = Exclude<RiskAlertDetails, { kind: "manual" }>;
