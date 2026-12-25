import { expect, it } from "vitest";
import { RISK_ALERT_KINDS } from "./risk-alerts.js";

// The database enum is built from this list, so a change here is a migration.
it("lists the agreed alert kinds", () => {
  expect(RISK_ALERT_KINDS).toEqual([
    "procurement_shortfall",
    "low_stock_cover",
    "milestone_overdue",
    "price_below_plan",
    "manual",
  ]);
});
