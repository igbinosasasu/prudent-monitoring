import type { tags } from "typia";
import type { CurrentPrice } from "../market/market.types";

export type AlertKind =
  "procurement_shortfall" | "low_stock_cover" | "milestone_overdue";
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
