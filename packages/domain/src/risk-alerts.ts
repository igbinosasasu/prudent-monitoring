export const RISK_ALERT_KINDS = [
  "procurement_shortfall",
  "low_stock_cover",
  "milestone_overdue",
] as const;

export type RiskAlertKind = (typeof RISK_ALERT_KINDS)[number];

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
      priceKoboPerTonne: number;
      outstandingPrincipalKobo: number;
      /** Calendar date of the price used, YYYY-MM-DD. */
      priceObservedOn: string;
      priceSourceName: string;
    }
  | {
      kind: "milestone_overdue";
      milestoneId: string;
      title: string;
      /** YYYY-MM-DD. */
      dueOn: string;
    };
