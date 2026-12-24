export const RISK_ALERT_KINDS = [
  "procurement_shortfall",
  "low_stock_cover",
  "milestone_overdue",
] as const;

export type RiskAlertKind = (typeof RISK_ALERT_KINDS)[number];
