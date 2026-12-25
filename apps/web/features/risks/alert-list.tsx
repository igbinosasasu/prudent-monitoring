"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { Skeleton } from "@prudent/ui/components/skeleton";
import {
  formatCover,
  formatDate,
  formatPercent,
  formatTonnes,
} from "@prudent/ui/lib/format";
import { formatNaira } from "@prudent/ui/lib/money";
import { Pagination, usePage } from "@prudent/ui/components/pagination";
import { cn } from "@prudent/ui/lib/utils";
import { CircleCheck, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  formatRate,
  formatSourceAmount,
  RateAttribution,
} from "@/features/prices/price-words";
import type { Portal } from "@/features/session/portals";
import { CloseRisk, RaiseRisk } from "./manual-risks";
import { RecommendationList } from "./recommendations";
import { useAlerts, useVisibleAlerts, type Alert } from "./risks-queries";

type Figures = Alert["figures"];

/** The alert in one plain sentence, with its numbers. */
export function alertSentence(figures: Figures): string {
  switch (figures.kind) {
    case "procurement_shortfall":
      return `Procurement is ${formatPercent(figures.shortfallBps)} behind plan: ${formatTonnes(figures.procuredVolumeKg)} of ${formatTonnes(figures.plannedVolumeKg)} procured, against a ${formatPercent(figures.thresholdBps)} alert threshold.`;
    case "low_stock_cover":
      return `Unsold stock covers ${formatCover(figures.coverHundredths)} times what is owed, at ${formatNaira(figures.price.koboPerTonne, "detail")} per tonne.`;
    case "milestone_overdue":
      return `"${figures.title}" was due ${formatDate(figures.dueOn)} and is not complete.`;
    case "price_below_plan":
      return `Today's price, ${formatNaira(figures.price.koboPerTonne, "detail")} per tonne, is ${formatPercent(figures.belowPlanBps)} below the projected selling price of ${formatNaira(figures.projectedSaleKoboPerTonne, "detail")}.`;
    case "manual":
      return figures.finding;
  }
}

const ORIGIN_WORDS = {
  live: "live feed",
  recorded: "recorded",
  simulated: "simulated",
} as const;

const RULE_TITLES: Record<Exclude<Figures["kind"], "manual">, string> = {
  procurement_shortfall: "Procurement shortfall",
  low_stock_cover: "Low stock cover",
  milestone_overdue: "Milestone overdue",
  price_below_plan: "Price below plan",
};

function titleOf(figures: Figures): string {
  return figures.kind === "manual" ? figures.title : RULE_TITLES[figures.kind];
}

/** The rules in the order a reader meets them, for the line above the list. */
const RULES_IN_WORDS =
  "Rules raise alerts by themselves when procurement falls behind plan, stock cover drops below 1.00, a milestone is overdue or today's price is 10% or more below the projected selling price. Each resolves by itself once its rule no longer fires.";

function priceSource(
  price: Extract<Figures, { kind: "low_stock_cover" }>["price"],
) {
  return `${price.sourceName}, ${ORIGIN_WORDS[price.origin]}, ${formatDate(price.observedOn)}`;
}

interface Figure {
  label: string;
  value: ReactNode;
  /** Where a figure came from: a line under the tiles, not a tile. */
  note?: boolean;
}

/** The alert's numbers as small tiles, with where they came from below. */
function FigureTiles({ figures }: { figures: Figure[] }) {
  const tiles = figures.filter((figure) => !figure.note);
  const notes = figures.filter((figure) => figure.note);
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((figure) => (
          <div
            key={figure.label}
            className="flex flex-col gap-1 rounded-field bg-secondary px-3 py-2.5"
          >
            <dt className="text-caption text-muted-foreground">
              {figure.label}
            </dt>
            <dd className="text-label tabular-nums">{figure.value}</dd>
          </div>
        ))}
      </dl>
      {notes.map((figure) => (
        <div
          key={figure.label}
          className="flex flex-wrap gap-x-1.5 text-caption text-muted-foreground"
        >
          <span>{figure.label}:</span>
          <span>{figure.value}</span>
        </div>
      ))}
    </div>
  );
}

function numbersOf(figures: Figures): Figure[] {
  switch (figures.kind) {
    case "procurement_shortfall":
      return [
        { label: "Planned", value: formatTonnes(figures.plannedVolumeKg) },
        { label: "Procured", value: formatTonnes(figures.procuredVolumeKg) },
        { label: "Behind plan", value: formatPercent(figures.shortfallBps) },
        {
          label: "Alert threshold",
          value: formatPercent(figures.thresholdBps),
        },
      ];
    case "low_stock_cover":
      return [
        { label: "Unsold stock", value: formatTonnes(figures.unsoldVolumeKg) },
        {
          label: "Price per tonne",
          value: (
            <MoneyFigure kobo={figures.price.koboPerTonne} style="detail" />
          ),
        },
        ...(figures.price.rate
          ? [
              {
                label: "Worked out from",
                note: true,
                value: (
                  <span className="flex flex-col">
                    <span>
                      {formatSourceAmount(
                        figures.price.amountMinor,
                        figures.price.currency,
                      )}{" "}
                      at {formatRate(figures.price.rate.nairaPerUnit)} per{" "}
                      {figures.price.currency},{" "}
                      {formatDate(figures.price.rate.observedOn)}
                    </span>
                    <RateAttribution />
                  </span>
                ),
              },
            ]
          : []),
        {
          label: "Price source",
          value: priceSource(figures.price),
          note: true,
        },
        ...(figures.outstandingPrincipalKobo === undefined
          ? []
          : [
              {
                label: "Outstanding",
                value: (
                  <MoneyFigure
                    kobo={figures.outstandingPrincipalKobo}
                    style="detail"
                  />
                ),
              },
            ]),
        { label: "Cover", value: formatCover(figures.coverHundredths) },
      ];
    case "milestone_overdue":
      return [
        { label: "Milestone", value: figures.title },
        { label: "Due", value: formatDate(figures.dueOn) },
      ];
    case "price_below_plan":
      return [
        {
          label: "Today's price per tonne",
          value: (
            <MoneyFigure kobo={figures.price.koboPerTonne} style="detail" />
          ),
        },
        {
          label: "Projected selling price",
          value: (
            <MoneyFigure
              kobo={figures.projectedSaleKoboPerTonne}
              style="detail"
            />
          ),
        },
        ...(figures.procurementKoboPerTonne === null
          ? []
          : [
              {
                label: "Procurement price",
                value: (
                  <MoneyFigure
                    kobo={figures.procurementKoboPerTonne}
                    style="detail"
                  />
                ),
              },
            ]),
        { label: "Below plan", value: formatPercent(figures.belowPlanBps) },
        {
          label: "Price source",
          value: priceSource(figures.price),
          note: true,
        },
      ];
    case "manual":
      return [];
  }
}

function LoadFailed({ retry }: { retry: () => void }) {
  return (
    <Card>
      <ErrorState
        title="Risks could not be loaded"
        description="The connection to Prudent Monitoring failed. Check your connection, then try again."
        action={
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        }
      />
    </Card>
  );
}

/** The risks tab of one transaction. */
export function AlertList({
  portal,
  transactionId,
  completed,
}: {
  portal: Portal;
  transactionId: string;
  completed: boolean;
}) {
  const alerts = useAlerts(transactionId);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-2xl text-body text-muted-foreground">
          {RULES_IN_WORDS} A Prudent verifier can also raise a risk from a
          published report.
        </p>
        {portal === "prudent" && (
          <RaiseRisk transactionId={transactionId} completed={completed} />
        )}
      </div>
      {alerts.isPending ? (
        <AlertSkeleton cards={1} />
      ) : alerts.isError ? (
        <LoadFailed retry={() => alerts.refetch()} />
      ) : alerts.data.length === 0 ? (
        <Card>
          <EmptyState
            title="No risks raised"
            description="Nothing on this transaction has broken a rule or been raised by Prudent."
          />
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {alerts.data.map((alert) => (
            <li key={alert.id}>
              <AlertCard alert={alert} portal={portal} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const EMPTY_ALERTS: Record<Portal, string> = {
  prudent: "No transaction has broken a rule, and Prudent has raised no risk.",
  investor:
    "None of your transactions has broken a rule. Alerts appear here by themselves when one does.",
  investee:
    "None of your transactions has broken a rule. Alerts appear here by themselves when one does.",
};

/** Every alert the person may see: open first, then resolved. */
export function AllAlerts({ portal }: { portal: Portal }) {
  const alerts = useVisibleAlerts();
  if (alerts.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-28 rounded-inner" />
        <AlertSkeleton cards={2} />
      </div>
    );
  }
  if (alerts.isError) return <LoadFailed retry={() => alerts.refetch()} />;
  if (alerts.data.length === 0) {
    return (
      <Card>
        <EmptyState title="No alerts" description={EMPTY_ALERTS[portal]} />
      </Card>
    );
  }
  const open = alerts.data.filter((alert) => alert.status === "open");
  const resolved = alerts.data.filter((alert) => alert.status === "resolved");
  return (
    <div className="flex flex-col gap-10">
      <AlertGroup title={`Open (${open.length})`} empty="Nothing is open.">
        {open.map((alert) => (
          <AlertCard
            key={alert.id}
            alert={alert}
            portal={portal}
            showTransaction
          />
        ))}
      </AlertGroup>
      {resolved.length > 0 && (
        <AlertGroup title={`Resolved (${resolved.length})`} empty="">
          {resolved.map((alert) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              portal={portal}
              showTransaction
            />
          ))}
        </AlertGroup>
      )}
    </div>
  );
}

const ALERTS_PER_PAGE = 10;

function AlertGroup({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode[];
}) {
  const page = usePage(children, ALERTS_PER_PAGE);
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-section-title">{title}</h2>
      {children.length === 0 ? (
        <p className="text-body text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {page.rows.map((child, index) => (
            <li key={index}>{child}</li>
          ))}
        </ul>
      )}
      <Pagination
        page={page.page}
        pageSize={ALERTS_PER_PAGE}
        total={children.length}
        onPageChange={page.setPage}
        label={title}
      />
    </section>
  );
}

/** Alert cards as they will appear: icon, title, a sentence and figures. */
function AlertSkeleton({ cards }: { cards: number }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      {Array.from({ length: cards }, (_, card) => (
        <div
          key={card}
          className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-card sm:p-6"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-full" />
            <Skeleton className="h-6 w-48 rounded-inner" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-full max-w-xl rounded-inner" />
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex justify-between gap-6">
                <Skeleton className="h-4 w-32 rounded-inner" />
                <Skeleton className="h-4 w-24 rounded-inner" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// The tinted icon repeats what the badge says, so severity reads at a glance
// down a long list; the badge keeps it in words.
const TONES = {
  critical: {
    icon: "bg-destructive-muted text-destructive",
    Icon: OctagonAlert,
  },
  warning: {
    icon: "bg-warning-muted text-warning",
    Icon: TriangleAlert,
  },
  resolved: {
    icon: "bg-success-muted text-success",
    Icon: CircleCheck,
  },
} as const;

function AlertCard({
  alert,
  portal,
  showTransaction = false,
}: {
  alert: Alert;
  portal: Portal;
  showTransaction?: boolean;
}) {
  const transactionHref = `/${portal}/transactions/${alert.transaction.id}`;
  const tone = TONES[alert.status === "open" ? alert.severity : "resolved"];
  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full",
              tone.icon,
            )}
          >
            <tone.Icon className="size-[18px]" />
          </span>
          <h3 className="text-section-title">{titleOf(alert.figures)}</h3>
          {alert.status === "open" ? (
            <Badge
              variant={
                alert.severity === "critical" ? "destructive" : "warning"
              }
            >
              {alert.severity === "critical" ? "Critical" : "Warning"}
            </Badge>
          ) : (
            <Badge variant="success">Resolved</Badge>
          )}
        </div>
        {showTransaction && (
          <Link
            href={`${transactionHref}?tab=risks`}
            className="-my-2.5 w-fit py-2.5 text-label text-brand hover:underline"
          >
            {alert.transaction.reference} · {alert.transaction.title}
          </Link>
        )}
        <p className="text-body whitespace-pre-line">
          {alertSentence(alert.figures)}
        </p>
        {alert.figures.kind !== "manual" && (
          <FigureTiles figures={numbersOf(alert.figures)} />
        )}
        {alert.closing && (
          <div className="flex flex-col gap-1 rounded-inner bg-secondary px-4 py-3">
            <p className="text-label">Closed by {alert.closing.by}</p>
            <p className="text-body whitespace-pre-line">
              {alert.closing.note}
            </p>
          </div>
        )}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
          <span>
            {alert.raisedBy.kind === "rule"
              ? "Raised by rule"
              : `Raised by Prudent, ${alert.raisedBy.name}`}
          </span>
          <span>Opened {formatDate(alert.openedAt.slice(0, 10))}</span>
          {alert.resolvedAt && (
            <span>Resolved {formatDate(alert.resolvedAt.slice(0, 10))}</span>
          )}
          {alert.reportVersion && (
            <Link
              className="-my-2.5 py-2.5 text-brand hover:underline"
              href={`${transactionHref}/reports/${alert.reportVersion.reportId}?version=${alert.reportVersion.version}`}
            >
              From report version {alert.reportVersion.version}
            </Link>
          )}
        </p>
        {portal === "prudent" &&
          alert.raisedBy.kind === "prudent" &&
          alert.status === "open" && <CloseRisk alert={alert} />}
        <RecommendationList alert={alert} portal={portal} />
      </div>
    </Card>
  );
}
