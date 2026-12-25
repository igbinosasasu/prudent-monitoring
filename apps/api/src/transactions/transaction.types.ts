import type {
  CoverView,
  MilestoneProgress,
  MonitoringFigures,
} from "../risks/risk.types";
import type { tags } from "typia";

export type TransactionStatus = "active" | "completed" | "cancelled";

export interface TransactionSummary {
  id: string;
  reference: string;
  title: string;
  investee: { id: string; name: string };
  commodity: { id: string; slug: string; name: string };
  status: TransactionStatus;
  /** When the last investment closed; null while active. */
  completedAt: string | null;
  /**
   * Principal still owed, in kobo. For an investor, its own investment only;
   * for Prudent and the investee, the total across every investor.
   */
  outstandingPrincipalKobo: number;
}

export interface RepaymentView {
  id: string;
  amountKobo: number;
  /** YYYY-MM-DD */
  receivedOn: string;
  reference: string;
  recordedAt: string;
  /** Set on a reversal: the repayment it undoes, and why. */
  reverses: { id: string; reason: string } | null;
  /** Set on a repayment that has been reversed. */
  reversedBy: string | null;
}

export interface InvestmentView {
  id: string;
  investor: { id: string; name: string };
  principalKobo: number;
  repaidKobo: number;
  outstandingPrincipalKobo: number;
  /** YYYY-MM-DD */
  principalDueOn: string;
  /** YYYY-MM-DD */
  contractStartsOn: string;
  /** YYYY-MM-DD */
  contractEndsOn: string;
  closed: boolean;
  /** Repayments and reversals in the order received: the figures come from these. */
  repayments: RepaymentView[];
}

/** Today's market price against the transaction's own prices. */
export interface MarketFigures {
  /**
   * Today's price less the procurement price, per tonne and in basis points
   * of the procurement price. An estimate: the stock is sold later. Null
   * without both prices.
   */
  estimatedMargin: { koboPerTonne: number; bps: number } | null;
  /**
   * The price at which selling the unsold stock repays what is owed, and how
   * far today's price can fall before reaching it, in basis points (null
   * without a price). Null without unsold stock or anything owed, and always
   * null for an investor: with the stock figures it would reveal what the
   * other investors are owed.
   */
  breakEven: { koboPerTonne: number; roomBps: number | null } | null;
  /**
   * What the plan expects to earn on the planned volume at the projected
   * price, and what the stock procured so far would earn at today's price.
   * Both before transport, storage and other costs.
   */
  earnings: { plan: EarningsView; today: EarningsView };
  /** Stock cover today and if today's price fell by 10% and by 20%. */
  coverUnderFalls: CoverAtFallView[];
}

export type EarningsView =
  | {
      known: true;
      volumeKg: number;
      sellKoboPerTonne: number;
      profitKobo: number;
      /** Basis points of the cost of buying the volume. */
      profitBps: number;
    }
  | {
      known: false;
      reason:
        | "no_procurement_price"
        | "no_projected_price"
        | "no_published_report"
        | "nothing_procured"
        | "no_price";
    };

export interface CoverAtFallView {
  fallBps: number;
  priceKoboPerTonne: number | null;
  cover: CoverView;
}

/** One published visit: what had been procured and sold by then. */
export interface VisitPoint {
  reportId: string;
  /** YYYY-MM-DD */
  visitedOn: string;
  procuredVolumeKg: number;
  soldVolumeKg: number;
}

export interface TransactionDetail extends TransactionSummary {
  activity: string;
  location: string;
  /** YYYY-MM-DD */
  startsOn: string;
  /** YYYY-MM-DD */
  endsOn: string;
  plannedVolumeKg: number;
  procurementPriceKoboPerTonne: number | null;
  projectedSalePriceKoboPerTonne: number | null;
  shortfallThresholdBps: number;
  /** An investor sees only its own investment. */
  investments: InvestmentView[];
  milestones: MilestoneProgress[];
  monitoring: MonitoringFigures;
  market: MarketFigures;
  /** Procured and sold at each published visit, by visit date. */
  visits: VisitPoint[];
  /** True once a report is published: the terms can no longer change. */
  termsLocked: boolean;
}

type Text<Longest extends number> = string &
  tags.MinLength<1> &
  tags.MaxLength<Longest>;
type Kobo = number & tags.Type<"int64"> & tags.Minimum<1>;
type CalendarDate = string & tags.Format<"date">;

export interface InvestmentInput {
  investorId: string & tags.Format<"uuid">;
  principalKobo: Kobo;
  principalDueOn: CalendarDate;
  contractStartsOn: CalendarDate;
  contractEndsOn: CalendarDate;
}

export interface MilestoneInput {
  title: Text<160>;
  dueOn: CalendarDate;
}

export interface TransactionTermsInput {
  commodityId: string & tags.Format<"uuid">;
  title: Text<120>;
  activity: Text<2000>;
  location: Text<120>;
  plannedVolumeKg: number & tags.Type<"int64"> & tags.Minimum<1>;
  procurementPriceKoboPerTonne: Kobo | null;
  projectedSalePriceKoboPerTonne: Kobo | null;
  shortfallThresholdBps: number &
    tags.Type<"int32"> &
    tags.Minimum<1> &
    tags.Maximum<10000>;
  startsOn: CalendarDate;
  endsOn: CalendarDate;
}

export interface CreateTransactionInput extends TransactionTermsInput {
  investeeId: string & tags.Format<"uuid">;
  investments: InvestmentInput[] & tags.MinItems<1> & tags.MaxItems<20>;
  milestones: MilestoneInput[] & tags.MinItems<1> & tags.MaxItems<50>;
}

/** A milestone that keeps its id is changed; one without an id is added. */
export interface MilestoneChange extends MilestoneInput {
  id?: string & tags.Format<"uuid">;
}

/**
 * Only the parts given change. A list given replaces the current one: an
 * investor or milestone left out is removed. The investee cannot change.
 */
export interface UpdateTransactionInput extends Partial<TransactionTermsInput> {
  investments?: InvestmentInput[] & tags.MinItems<1> & tags.MaxItems<20>;
  milestones?: MilestoneChange[] & tags.MinItems<1> & tags.MaxItems<50>;
}

export interface PastDealQuery {
  investeeId: string & tags.Format<"uuid">;
}

/** One of an investee's earlier transactions, offered as a starting point. */
export interface PastDeal {
  id: string;
  reference: string;
  title: string;
  commodity: { id: string; name: string };
  /** YYYY-MM-DD, shown to tell deals apart; never copied. */
  startsOn: string;
  status: TransactionStatus;
  investors: { id: string; name: string }[];
  /**
   * Everything "Use this deal" copies. No amounts, prices or dates: those
   * must be agreed again for every deal.
   */
  copy: {
    commodityId: string;
    investorIds: string[];
    location: string;
    activity: string;
    shortfallThresholdBps: number;
    milestoneTitles: string[];
  };
}
