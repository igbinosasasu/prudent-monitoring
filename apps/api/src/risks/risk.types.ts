import type { tags } from "typia";
import type { CurrentPrice } from "../market/market.types";

export type AlertKind =
  | "procurement_shortfall"
  | "low_stock_cover"
  | "milestone_overdue"
  | "price_below_plan"
  | "manual";
export type AlertSeverity = "warning" | "critical";

export type CoverView =
  | {
      known: true;
      /** Cover times 100, rounded down: 140 reads 1.40. */
      coverHundredths: number;
      low: boolean;
    }
  | {
      known: false;
      reason:
        "no_published_report" | "nothing_outstanding" | "all_sold" | "no_price";
    };

/** What the current published report says, measured against the plan. */
export interface MonitoringFigures {
  /** The report with the latest visit date; null before the first is published. */
  currentReport: { id: string; version: number; visitedOn: string } | null;
  plannedVolumeKg: number;
  procuredVolumeKg: number | null;
  soldVolumeKg: number | null;
  /** Shortfall against plan in basis points; null without a report. */
  shortfallBps: number | null;
  shortfallThresholdBps: number;
  cover: CoverView;
  /** The current price, with its source and age; null when none can be worked out. */
  price: CurrentPrice | null;
}

export interface MilestoneProgress {
  id: string;
  title: string;
  dueOn: string;
  position: number;
  state: "completed" | "upcoming" | "overdue";
  completedOn: string | null;
}

export type AlertFigures =
  | {
      kind: "procurement_shortfall";
      plannedVolumeKg: number;
      procuredVolumeKg: number;
      thresholdBps: number;
      shortfallBps: number;
    }
  | {
      kind: "low_stock_cover";
      unsoldVolumeKg: number;
      price: PriceUsedView;
      coverHundredths: number;
      /**
       * Left out for an investor: with the cover it would reveal what the
       * other investors are owed.
       */
      outstandingPrincipalKobo?: number;
    }
  | {
      kind: "milestone_overdue";
      milestoneId: string;
      title: string;
      dueOn: string;
    }
  | {
      kind: "price_below_plan";
      projectedSaleKoboPerTonne: number;
      procurementKoboPerTonne: number | null;
      price: PriceUsedView;
      /** How far today's price is below the projected price, in basis points of it. */
      belowPlanBps: number;
    }
  | {
      kind: "manual";
      title: string;
      finding: string;
    };

/** The price an alert's rule used, kept so the figure can be checked later. */
export interface PriceUsedView {
  koboPerTonne: number;
  amountMinor: number;
  currency: string;
  /** YYYY-MM-DD */
  observedOn: string;
  sourceName: string;
  origin: "live" | "recorded" | "simulated";
  rate: { nairaPerUnit: string; observedOn: string; sourceName: string } | null;
}

export interface Breach {
  severity: AlertSeverity;
  figures: AlertFigures;
}

export interface RecommendationView {
  id: string;
  action: string;
  responsibleParty: "investor" | "investee" | "prudent";
  /** YYYY-MM-DD */
  dueOn: string;
  /** Overdue once the due date has passed and it is not completed. */
  state: "open" | "overdue" | "completed";
  createdBy: string;
  createdAt: string;
  completedAt: string | null;
}

export interface AlertView extends Breach {
  id: string;
  /** A rule's alert, or a risk a Prudent verifier raised from a published report. */
  raisedBy: { kind: "rule" } | { kind: "prudent"; name: string };
  /** How a manual risk was closed; null while open and for a rule's alert. */
  closing: { by: string; note: string } | null;
  transaction: { id: string; reference: string; title: string };
  recommendations: RecommendationView[];
  status: "open" | "resolved";
  openedAt: string;
  resolvedAt: string | null;
  /** The report version the alert was raised or last refreshed from. */
  reportVersion: { reportId: string; version: number } | null;
}

/** Everything publishing would change, worked out by the same functions. */
export interface RiskPicture {
  figures: MonitoringFigures;
  milestones: MilestoneProgress[];
  alerts: Breach[];
}

export interface RecommendationInput {
  action: string & tags.MinLength<1> & tags.MaxLength<2000>;
  responsibleParty: "investor" | "investee" | "prudent";
  /** YYYY-MM-DD, today or later. */
  dueOn: string & tags.Format<"date">;
}

/** A risk the rules cannot see, raised by a verifier from a published report. */
export interface RaiseRiskInput {
  title: string & tags.MinLength<1> & tags.MaxLength<160>;
  finding: string & tags.MinLength<1> & tags.MaxLength<4000>;
  severity: AlertSeverity;
  /** A report on the same transaction with a published version. */
  reportId: string & tags.Format<"uuid">;
}

export interface CloseRiskInput {
  note: string & tags.MinLength<1> & tags.MaxLength<2000>;
}

export interface OpenAlertCount {
  open: number;
}
