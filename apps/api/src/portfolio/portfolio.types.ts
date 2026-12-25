import type { tags } from "typia";
import type {
  AlertKind,
  MilestoneProgress,
  MonitoringFigures,
  RecommendationView,
} from "../risks/risk.types";

export interface PortfolioTransaction {
  id: string;
  reference: string;
  title: string;
  investee: { id: string; name: string };
  commodity: string;
  status: "active" | "completed" | "cancelled";
  /** When the last investment closed; null until then. */
  completedAt: string | null;
  /** Amounts cover only the investments the person may see. */
  principalKobo: number;
  repaidKobo: number;
  outstandingPrincipalKobo: number;
  /** The earliest date principal is still due, and how much is due then. */
  nextPrincipalDue: { dueOn: string; amountKobo: number } | null;
  monitoring: MonitoringFigures;
  nextMilestone: MilestoneProgress | null;
  /** Every milestone in order, with whether it is completed, next or overdue. */
  milestones: MilestoneProgress[];
  /** Principal still owed and repaid per due date, for the visible investments. */
  dues: { dueOn: string; outstandingKobo: number; repaidKobo: number }[];
  stock: StockWorth;
  openAlerts: number;
  criticalAlerts: number;
}

/** Unsold stock at today's price, against what is owed on the deal. */
export type StockWorth =
  | {
      known: true;
      unsoldVolumeKg: number;
      valueKobo: number;
      owedKobo: number;
    }
  | {
      known: false;
      reason:
        "no_published_report" | "nothing_outstanding" | "all_sold" | "no_price";
    };

/** A date coming up on one of the person's deals. */
export interface UpcomingDate {
  kind: "principal" | "milestone";
  /** YYYY-MM-DD */
  dueOn: string;
  /** The milestone's title, or the investor whose principal falls due. */
  title: string;
  /** Principal falling due, for "principal"; null for a milestone. */
  amountKobo: number | null;
  overdue: boolean;
  transaction: { id: string; reference: string; title: string };
}

export interface PortfolioAction extends RecommendationView {
  alertId: string;
  alertKind: AlertKind;
  transaction: { id: string; reference: string; title: string };
}

/** What each home page answers first, worked out for the person asking. */
export interface Portfolio {
  /** Deployed: principal across the transactions the person may see. */
  principalKobo: number;
  repaidKobo: number;
  outstandingPrincipalKobo: number;
  openAlerts: number;
  criticalAlerts: number;
  transactions: PortfolioTransaction[];
  /** Outstanding principal per commodity, largest first. */
  byCommodity: { commodity: string; outstandingKobo: number }[];
  /** Outstanding principal per investee, largest first. */
  byInvestee: { investee: string; outstandingKobo: number }[];
  /** Open alerts per kind, with how many are critical. */
  alertsByKind: { kind: AlertKind; open: number; critical: number }[];
  /** Principal dates and unfinished milestones, earliest first. */
  upcoming: UpcomingDate[];
  /** Milestones not yet completed and due within the next 30 days. */
  milestonesDueSoon: UpcomingDate[];
  /**
   * Open recommendations the person is responsible for: Prudent sees all,
   * an investee those for the investee, an investor those for investors.
   */
  actions: PortfolioAction[];
}

export interface ActivityQuery {
  transactionId?: string & tags.Format<"uuid">;
  limit?: number & tags.Type<"int32"> & tags.Minimum<1> & tags.Maximum<200>;
  /** How many of the newest events to skip, for later pages. */
  offset?: number & tags.Type<"int32"> & tags.Minimum<0>;
  /** Leaves out sign-ins and sign-outs, which would crowd a short list. */
  withoutSessions?: boolean;
}

/** One page of the audit trail, with how many events match in all. */
export interface ActivityPage {
  entries: ActivityEntry[];
  total: number;
}

export interface ActivityEntry {
  id: string;
  action: string;
  at: string;
  /** Null when the system acted on its own, such as opening an alert. */
  actor: string | null;
  transaction: { id: string; reference: string; title: string } | null;
  details: Record<string, unknown>;
}

export interface AccessEntry {
  transaction: { id: string; reference: string; title: string };
  investor: { id: string; name: string };
  contractStartsOn: string;
  contractEndsOn: string;
  closed: boolean;
}
