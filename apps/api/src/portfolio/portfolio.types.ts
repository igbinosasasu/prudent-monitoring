import type { tags } from "typia";
import type {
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
  openAlerts: number;
  criticalAlerts: number;
}

export interface PortfolioAction extends RecommendationView {
  alertId: string;
  alertKind: "procurement_shortfall" | "low_stock_cover" | "milestone_overdue";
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
