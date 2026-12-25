"use client";

import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";
import { Card } from "@prudent/ui/components/card";
import { BarChart, ChartCard, ChartTable } from "@prudent/ui/components/charts";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { formatDate, formatTonnes } from "@prudent/ui/lib/format";
import { formatNaira } from "@prudent/ui/lib/money";
import Link from "next/link";
import { coverUnknownSentence } from "@/features/risks/cover-reading";
import type { Portal } from "@/features/session/portals";
import {
  useAccess,
  type Portfolio,
  type PortfolioTransaction,
} from "./portfolio-queries";

const money = (kobo: number) => formatNaira(kobo, "detail");
const moneyAxis = (kobo: number) => formatNaira(kobo, "summary");

const ALERT_KINDS: Record<Portfolio["alertsByKind"][number]["kind"], string> = {
  procurement_shortfall: "Procurement shortfall",
  low_stock_cover: "Low stock cover",
  milestone_overdue: "Milestone overdue",
  price_below_plan: "Price below plan",
  manual: "Raised by Prudent",
};

/** Outstanding principal per commodity, largest first. */
export function MoneyByCommodity({ portfolio }: { portfolio: Portfolio }) {
  const rows = portfolio.byCommodity;
  return (
    <ChartCard
      question="Where is my money?"
      description="Your principal still outstanding, by commodity."
      empty={
        rows.every((row) => row.outstandingKobo === 0)
          ? "Nothing is outstanding."
          : null
      }
      table={
        <ChartTable
          caption="Outstanding by commodity"
          rows={rows}
          category={{ header: "Commodity", cell: (row) => row.commodity }}
          columns={[
            {
              header: "Outstanding",
              cell: (row) => money(row.outstandingKobo),
            },
          ]}
        />
      }
    >
      <BarChart
        rows={rows}
        across
        category={(row) => row.commodity}
        series={[
          {
            key: "outstanding",
            label: "Outstanding",
            tone: "first",
            value: (row) => row.outstandingKobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

/** Repaid beside outstanding for each deal. */
export function RepaidByDeal({ portfolio }: { portfolio: Portfolio }) {
  const rows = portfolio.transactions;
  return (
    <ChartCard
      question="How much has come back?"
      description="For each transaction, your principal repaid and still outstanding."
      legend={[
        { label: "Repaid", tone: "first" },
        { label: "Outstanding", tone: "second" },
      ]}
      table={
        <ChartTable
          caption="Repaid and outstanding by transaction"
          rows={rows}
          category={{ header: "Transaction", cell: (row) => row.reference }}
          columns={[
            { header: "Repaid", cell: (row) => money(row.repaidKobo) },
            {
              header: "Outstanding",
              cell: (row) => money(row.outstandingPrincipalKobo),
            },
          ]}
        />
      }
    >
      <BarChart
        rows={rows}
        category={(row) => row.reference}
        series={[
          {
            key: "repaid",
            label: "Repaid",
            tone: "first",
            value: (row) => row.repaidKobo,
          },
          {
            key: "outstanding",
            label: "Outstanding",
            tone: "second",
            value: (row) => row.outstandingPrincipalKobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

/** Planned against procured, and sold for the investee, per deal. */
export function ProcurementByDeal({
  portfolio,
  question,
  withSold,
}: {
  portfolio: Portfolio;
  question: string;
  withSold: boolean;
}) {
  const rows = portfolio.transactions;
  const tonnes = (kg: number | null) =>
    kg === null ? "No report yet" : formatTonnes(kg);
  return (
    <ChartCard
      question={question}
      description="Tonnes at each transaction's latest published report, against its plan."
      legend={[
        { label: "Planned", tone: "plan" },
        { label: "Procured", tone: "first" },
        ...(withSold ? [{ label: "Sold", tone: "second" } as const] : []),
      ]}
      empty={
        rows.every((row) => row.monitoring.procuredVolumeKg === null)
          ? "No report has been published yet, so nothing has been counted."
          : null
      }
      table={
        <ChartTable
          caption="Planned, procured and sold by transaction"
          rows={rows}
          category={{ header: "Transaction", cell: (row) => row.reference }}
          columns={[
            {
              header: "Planned",
              cell: (row) => formatTonnes(row.monitoring.plannedVolumeKg),
            },
            {
              header: "Procured",
              cell: (row) => tonnes(row.monitoring.procuredVolumeKg),
            },
            ...(withSold
              ? [
                  {
                    header: "Sold",
                    cell: (row: PortfolioTransaction) =>
                      tonnes(row.monitoring.soldVolumeKg),
                  },
                ]
              : []),
          ]}
        />
      }
    >
      <BarChart
        rows={rows}
        category={(row) => row.reference}
        series={[
          {
            key: "planned",
            label: "Planned",
            tone: "plan",
            value: (row) => row.monitoring.plannedVolumeKg,
          },
          {
            key: "procured",
            label: "Procured",
            tone: "first",
            value: (row) => row.monitoring.procuredVolumeKg,
          },
          ...(withSold
            ? [
                {
                  key: "sold",
                  label: "Sold",
                  tone: "second",
                  value: (row: PortfolioTransaction) =>
                    row.monitoring.soldVolumeKg,
                } as const,
              ]
            : []),
        ]}
        format={formatTonnes}
      />
    </ChartCard>
  );
}

/** Principal owed per due date, one bar group per deal and date. */
export function OwedByDueDate({ portfolio }: { portfolio: Portfolio }) {
  const rows = portfolio.transactions.flatMap((row) =>
    row.dues.map((due) => ({
      ...due,
      label: `${row.reference}, ${formatDate(due.dueOn)}`,
    })),
  );
  return (
    <ChartCard
      question="What do I owe, and when?"
      description="Principal still owed on each due date, with what has been repaid beside it."
      legend={[
        { label: "Outstanding", tone: "second" },
        { label: "Repaid", tone: "first" },
      ]}
      empty={rows.length === 0 ? "Nothing is owed." : null}
      table={
        <ChartTable
          caption="Outstanding and repaid by due date"
          rows={rows}
          category={{ header: "Due", cell: (row) => row.label }}
          columns={[
            {
              header: "Outstanding",
              cell: (row) => money(row.outstandingKobo),
            },
            { header: "Repaid", cell: (row) => money(row.repaidKobo) },
          ]}
        />
      }
    >
      <BarChart
        across
        rows={rows}
        category={(row) => row.label}
        series={[
          {
            key: "outstanding",
            label: "Outstanding",
            tone: "second",
            value: (row) => row.outstandingKobo,
          },
          {
            key: "repaid",
            label: "Repaid",
            tone: "first",
            value: (row) => row.repaidKobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

/** Unsold stock at today's price against what is owed, per deal. */
export function StockWorth({ portfolio }: { portfolio: Portfolio }) {
  const rows = portfolio.transactions.flatMap((row) =>
    row.stock.known ? [{ reference: row.reference, ...row.stock }] : [],
  );
  const unknown = portfolio.transactions.flatMap((row) =>
    row.stock.known
      ? []
      : [`${row.reference}: ${coverUnknownSentence(row.stock.reason)}`],
  );
  return (
    <ChartCard
      question="What is my stock worth today?"
      description="Unsold stock at today's market price, against what is still owed. A simulated price is marked on the transaction's Market tab."
      legend={[
        { label: "Stock value", tone: "first" },
        { label: "Owed", tone: "second" },
      ]}
      empty={rows.length === 0 ? unknown.join(" ") || null : null}
      table={
        <>
          <ChartTable
            caption="Stock value and amount owed by transaction"
            rows={rows}
            category={{ header: "Transaction", cell: (row) => row.reference }}
            columns={[
              {
                header: "Unsold",
                cell: (row) => formatTonnes(row.unsoldVolumeKg),
              },
              { header: "Stock value", cell: (row) => money(row.valueKobo) },
              { header: "Owed", cell: (row) => money(row.owedKobo) },
            ]}
          />
          {unknown.map((line) => (
            <p key={line} className="mt-2 text-muted-foreground">
              {line}
            </p>
          ))}
        </>
      }
    >
      <BarChart
        rows={rows}
        category={(row) => row.reference}
        series={[
          {
            key: "value",
            label: "Stock value",
            tone: "first",
            value: (row) => row.valueKobo,
          },
          {
            key: "owed",
            label: "Owed",
            tone: "second",
            value: (row) => row.owedKobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

/** Outstanding principal per investee, largest first. */
export function OutstandingByInvestee({ portfolio }: { portfolio: Portfolio }) {
  const rows = portfolio.byInvestee;
  return (
    <ChartCard
      question="Who owes the most?"
      description="Principal still outstanding to every investor, by investee."
      empty={
        rows.every((row) => row.outstandingKobo === 0)
          ? "Nothing is outstanding."
          : null
      }
      table={
        <ChartTable
          caption="Outstanding by investee"
          rows={rows}
          category={{ header: "Investee", cell: (row) => row.investee }}
          columns={[
            {
              header: "Outstanding",
              cell: (row) => money(row.outstandingKobo),
            },
          ]}
        />
      }
    >
      <BarChart
        rows={rows}
        across
        category={(row) => row.investee}
        series={[
          {
            key: "outstanding",
            label: "Outstanding",
            tone: "first",
            value: (row) => row.outstandingKobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

/** Open alerts per kind, with how many of them are critical. */
export function AlertsByKind({ portfolio }: { portfolio: Portfolio }) {
  const rows = portfolio.alertsByKind;
  const count = (value: number) => String(value);
  return (
    <ChartCard
      question="What kind of alerts are open?"
      description="Open alerts across every transaction, by what raised them."
      legend={[
        { label: "Open", tone: "first" },
        { label: "Of which critical", tone: "second" },
      ]}
      empty={rows.length === 0 ? "No alert is open." : null}
      table={
        <ChartTable
          caption="Open alerts by kind"
          rows={rows}
          category={{ header: "Kind", cell: (row) => ALERT_KINDS[row.kind] }}
          columns={[
            { header: "Open", cell: (row) => count(row.open) },
            { header: "Critical", cell: (row) => count(row.critical) },
          ]}
        />
      }
    >
      <BarChart
        rows={rows}
        across
        category={(row) => ALERT_KINDS[row.kind]}
        series={[
          {
            key: "open",
            label: "Open",
            tone: "first",
            value: (row) => row.open,
          },
          {
            key: "critical",
            label: "Of which critical",
            tone: "second",
            value: (row) => row.critical,
          },
        ]}
        format={count}
      />
    </ChartCard>
  );
}

/** Dates in order: principal due and milestones, marked when overdue. */
export function UpcomingDates({
  dates,
  portal,
  title,
  empty,
}: {
  dates: Portfolio["upcoming"];
  portal: Portal;
  title: string;
  empty: string;
}) {
  return (
    <Card>
      <h2 className="text-section-title">{title}</h2>
      {dates.length === 0 ? (
        <p className="text-body text-muted-foreground">{empty}</p>
      ) : (
        <ol className="flex flex-col divide-y">
          {dates.map((date) => (
            <li
              key={`${date.kind}-${date.transaction.id}-${date.title}-${date.dueOn}`}
              className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-body">
                  {date.kind === "principal"
                    ? `Principal due to ${date.title}`
                    : date.title}
                </span>
                <Link
                  href={`/${portal}/transactions/${date.transaction.id}`}
                  className="-my-2.5 w-fit py-2.5 text-caption text-muted-foreground hover:text-foreground"
                >
                  {date.transaction.reference} · {date.transaction.title}
                </Link>
              </span>
              <span className="flex items-center gap-3 text-body tabular-nums">
                {date.amountKobo !== null && (
                  <MoneyFigure kobo={date.amountKobo} style="detail" />
                )}
                <Badge variant={date.overdue ? "destructive" : "neutral"}>
                  {date.overdue
                    ? `Overdue since ${formatDate(date.dueOn)}`
                    : formatDate(date.dueOn)}
                </Badge>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

const MILESTONE_BADGES: Record<
  "completed" | "next" | "upcoming" | "overdue",
  { label: string; variant: BadgeVariant }
> = {
  completed: { label: "Completed", variant: "success" },
  next: { label: "Next", variant: "info" },
  upcoming: { label: "Upcoming", variant: "neutral" },
  overdue: { label: "Overdue", variant: "destructive" },
};

/** Each deal's milestones in order: completed, next and overdue. */
export function MilestoneTimeline({ portfolio }: { portfolio: Portfolio }) {
  return (
    <Card>
      <h2 className="text-section-title">Milestones</h2>
      <div className="flex flex-col gap-6">
        {portfolio.transactions.map((row) => {
          const next = row.milestones.find(
            (milestone) => milestone.state === "upcoming",
          );
          return (
            <section key={row.id} className="flex flex-col gap-3">
              <Link
                href={`/investee/transactions/${row.id}`}
                className="-my-2.5 w-fit py-2.5 text-label hover:underline"
              >
                {row.reference} · {row.title}
              </Link>
              <ol className="flex flex-col gap-3 border-l pl-4">
                {row.milestones.map((milestone) => {
                  const badge =
                    MILESTONE_BADGES[
                      milestone.id === next?.id ? "next" : milestone.state
                    ];
                  return (
                    <li
                      key={milestone.id}
                      className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
                    >
                      <span
                        aria-hidden
                        className="absolute top-2 -left-[21px] size-2.5 rounded-full border-2 border-card bg-muted-foreground"
                      />
                      <span className="text-body">{milestone.title}</span>
                      <span className="flex items-center gap-3 text-body text-muted-foreground tabular-nums">
                        {milestone.completedOn
                          ? `Completed ${formatDate(milestone.completedOn)}`
                          : `Due ${formatDate(milestone.dueOn)}`}
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

/** The investors who can read the investee's records, and where to see why. */
export function WhoCanSee() {
  const access = useAccess();
  const byTransaction = new Map<string, { title: string; names: string[] }>();
  for (const entry of access.data ?? []) {
    const current = byTransaction.get(entry.transaction.reference) ?? {
      title: entry.transaction.title,
      names: [],
    };
    current.names.push(entry.investor.name);
    byTransaction.set(entry.transaction.reference, current);
  }
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-section-title">Who can see my records</h2>
        <Link
          href="/investee/access"
          className="-my-2.5 py-2.5 text-label text-brand hover:underline"
        >
          Access
        </Link>
      </div>
      {access.isPending ? (
        <div aria-busy="true" className="flex flex-col gap-3">
          <Skeleton className="h-4 w-48 rounded-inner" />
          <Skeleton className="h-4 w-64 rounded-inner" />
        </div>
      ) : access.isError ? (
        <p className="text-body text-muted-foreground">
          Access could not be loaded. The Access page lists it in full.
        </p>
      ) : byTransaction.size === 0 ? (
        <p className="text-body text-muted-foreground">
          No investor can see your records yet.
        </p>
      ) : (
        <ul className="flex flex-col divide-y">
          {[...byTransaction].map(([reference, entry]) => (
            <li
              key={reference}
              className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0"
            >
              <span className="text-body">{entry.names.join(", ")}</span>
              <span className="text-caption text-muted-foreground">
                {reference} · {entry.title}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
