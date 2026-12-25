"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { CoverMeter } from "@prudent/ui/components/cover-meter";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import {
  Skeleton,
  StatStripSkeleton,
  TableSkeleton,
} from "@prudent/ui/components/skeleton";
import { Stat, StatStrip } from "@prudent/ui/components/stat-strip";
import { formatDate, formatTonnes } from "@prudent/ui/lib/format";
import Link from "next/link";
import { useState, type ComponentProps, type ReactNode } from "react";
import { AwaitingVerification } from "@/features/reports/awaiting-verification";
import { useAwaitingVerification } from "@/features/reports/reports-queries";
import { coverReading } from "@/features/risks/cover-reading";
import { RecommendationCard } from "@/features/risks/recommendations";
import {
  byStatus,
  StatusFilter,
  TransactionStatus,
  type StatusChoice,
} from "@/features/transactions/status-filter";
import { ActivityList } from "./activity-list";
import {
  AlertsByKind,
  MilestoneTimeline,
  MoneyByCommodity,
  OutstandingByInvestee,
  OwedByDueDate,
  ProcurementByDeal,
  RepaidByDeal,
  StockWorth,
  UpcomingDates,
  WhoCanSee,
} from "./home-charts";
import {
  usePortfolio,
  type Portfolio,
  type PortfolioTransaction,
} from "./portfolio-queries";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function attention(portfolio: Portfolio): string {
  const needing = portfolio.transactions.filter(
    (row) => row.openAlerts > 0,
  ).length;
  return needing === 0
    ? "None needs attention."
    : `${needing} ${needing === 1 ? "needs" : "need"} attention.`;
}

/** Loading, failure and empty states shared by the three homes. */
function WithPortfolio({
  empty,
  children,
}: {
  empty: string;
  children: (portfolio: Portfolio) => ReactNode;
}) {
  const portfolio = usePortfolio();
  if (portfolio.isPending) {
    return (
      <div className="flex flex-col gap-8" aria-busy="true">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12 w-64 rounded-inner" />
          <Skeleton className="h-5 w-80 rounded-inner" />
        </div>
        <StatStripSkeleton />
        <TableSkeleton rows={3} columns={4} />
      </div>
    );
  }
  if (portfolio.isError) {
    return (
      <Card>
        <ErrorState
          title="Your figures could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => portfolio.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  if (portfolio.data.transactions.length === 0) {
    return (
      <Card>
        <EmptyState title="No transactions yet" description={empty} />
      </Card>
    );
  }
  return <>{children(portfolio.data)}</>;
}

function Headline({ figure, context }: { figure: ReactNode; context: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-headline-compact sm:text-headline">{figure}</p>
      <p className="text-body text-muted-foreground">{context}</p>
    </div>
  );
}

function Section({
  title,
  link,
  children,
}: {
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-section-title">{title}</h2>
        {link && (
          <Link
            href={link.href}
            className="-my-2.5 py-2.5 text-label text-brand hover:underline"
          >
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function procured(row: PortfolioTransaction): string {
  const { procuredVolumeKg, plannedVolumeKg } = row.monitoring;
  return procuredVolumeKg === null
    ? "No report yet"
    : `${formatTonnes(procuredVolumeKg)} of ${formatTonnes(plannedVolumeKg)}`;
}

function alertsCell(row: PortfolioTransaction) {
  if (row.openAlerts === 0) return <Badge variant="success">None open</Badge>;
  return (
    <Badge variant={row.criticalAlerts > 0 ? "destructive" : "warning"}>
      {plural(row.openAlerts, "open alert", "open alerts")}
    </Badge>
  );
}

function transactionCell(row: PortfolioTransaction) {
  return (
    <span className="flex flex-col items-start gap-0.5">
      <span>{row.title}</span>
      <span className="text-caption text-muted-foreground">
        {row.reference} · {row.investee.name}
      </span>
      {row.status !== "active" && (
        <TransactionStatus status={row.status} completedAt={row.completedAt} />
      )}
    </span>
  );
}

type TableProps = ComponentProps<typeof DataTable<PortfolioTransaction>>;

/** A home's transactions, with All, Active and Completed to choose from. */
function TransactionsTable({
  rows,
  ...table
}: Omit<TableProps, "caption" | "getRowKey">) {
  const [showing, setShowing] = useState<StatusChoice>("all");
  const shown = byStatus(rows, showing);
  return (
    <div className="flex flex-col gap-4">
      <StatusFilter value={showing} onChange={setShowing} />
      {shown.length === 0 ? (
        <Card>
          <EmptyState
            title={`No ${showing} transactions`}
            description="Choose All to see every transaction."
          />
        </Card>
      ) : (
        <DataTable
          caption="Your transactions"
          rows={shown}
          getRowKey={(row) => row.id}
          {...table}
        />
      )}
    </div>
  );
}

export function PrudentHome() {
  const awaiting = useAwaitingVerification();
  return (
    <WithPortfolio empty="Transactions appear here once they are created for an investee.">
      {(portfolio) => (
        <div className="flex flex-col gap-12">
          <div className="flex flex-col gap-8">
            <Headline
              figure={
                awaiting.data === undefined
                  ? "Reports awaiting verification"
                  : plural(
                      awaiting.data.length,
                      "report awaiting verification",
                      "reports awaiting verification",
                    )
              }
              context={`${plural(portfolio.openAlerts, "open alert", "open alerts")} across ${plural(portfolio.transactions.length, "transaction", "transactions")}.`}
            />
            <StatStrip>
              <Stat
                label="Awaiting verification"
                figure={awaiting.data?.length ?? "-"}
                context="Reports a verifier can act on"
              />
              <Stat
                label="Open alerts"
                figure={portfolio.openAlerts}
                context={
                  portfolio.criticalAlerts > 0
                    ? `${portfolio.criticalAlerts} critical`
                    : "None critical"
                }
              />
              <Stat
                label="Total outstanding"
                figure={
                  <MoneyFigure
                    kobo={portfolio.outstandingPrincipalKobo}
                    style="summary"
                  />
                }
                context="Principal owed to every investor"
              />
            </StatStrip>
          </div>
          <AwaitingVerification />
          <div className="grid gap-6 lg:grid-cols-2">
            <OutstandingByInvestee portfolio={portfolio} />
            <AlertsByKind portfolio={portfolio} />
          </div>
          <UpcomingDates
            dates={portfolio.milestonesDueSoon}
            portal="prudent"
            title="Milestones due in the next 30 days"
            empty="No milestone falls due in the next 30 days."
          />
          <Section
            title="Latest activity"
            link={{ href: "/prudent/activity", label: "All activity" }}
          >
            <ActivityList transactionId={null} pageSize={10} withoutSessions />
          </Section>
        </div>
      )}
    </WithPortfolio>
  );
}

export function InvestorHome() {
  return (
    <WithPortfolio empty="Transactions you have invested in appear here once Prudent records them.">
      {(portfolio) => (
        <div className="flex flex-col gap-12">
          <div className="flex flex-col gap-8">
            <Headline
              figure={
                <>
                  <MoneyFigure
                    kobo={portfolio.outstandingPrincipalKobo}
                    style="summary"
                  />{" "}
                  outstanding
                </>
              }
              context={`Your own principal, across ${plural(portfolio.transactions.length, "transaction", "transactions")}. ${attention(portfolio)}`}
            />
            <StatStrip>
              <Stat
                label="Outstanding"
                figure={
                  <MoneyFigure
                    kobo={portfolio.outstandingPrincipalKobo}
                    style="summary"
                  />
                }
                context="Still owed to you"
              />
              <Stat
                label="Deployed"
                figure={
                  <MoneyFigure kobo={portfolio.principalKobo} style="summary" />
                }
                context="Principal you invested"
              />
              <Stat
                label="Repaid"
                figure={
                  <MoneyFigure kobo={portfolio.repaidKobo} style="summary" />
                }
                context="Returned to you so far"
              />
            </StatStrip>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <MoneyByCommodity portfolio={portfolio} />
            <RepaidByDeal portfolio={portfolio} />
          </div>
          <ProcurementByDeal
            portfolio={portfolio}
            question="Is procurement on track?"
            withSold={false}
          />
          <UpcomingDates
            dates={portfolio.upcoming}
            portal="investor"
            title="Upcoming dates"
            empty="No principal or milestone is still to come."
          />
          <Section
            title="Transactions"
            link={{ href: "/investor/alerts", label: "Alerts" }}
          >
            <TransactionsTable
              rows={portfolio.transactions}
              getRowLink={(row) => (
                <Link href={`/investor/transactions/${row.id}`} />
              )}
              columns={[
                {
                  key: "title",
                  header: "Transaction",
                  onPhone: "title",
                  cell: transactionCell,
                },
                {
                  key: "procured",
                  header: "Procured against plan",
                  onPhone: "detail",
                  cell: procured,
                },
                {
                  key: "cover",
                  header: "Stock cover",
                  onPhone: "detail",
                  cell: (row) => (
                    <CoverMeter cover={coverReading(row.monitoring.cover)} />
                  ),
                },
                {
                  key: "alerts",
                  header: "Alerts",
                  onPhone: "detail",
                  cell: alertsCell,
                },
                {
                  key: "outstanding",
                  header: "Outstanding",
                  align: "end",
                  onPhone: "figure",
                  cell: (row) => (
                    <MoneyFigure
                      kobo={row.outstandingPrincipalKobo}
                      style="detail"
                    />
                  ),
                },
              ]}
            />
          </Section>
        </div>
      )}
    </WithPortfolio>
  );
}

export function InvesteeHome() {
  return (
    <WithPortfolio empty="Your business's transactions appear here once Prudent records them.">
      {(portfolio) => {
        const nextDue = portfolio.transactions
          .flatMap((row) =>
            row.nextPrincipalDue ? [row.nextPrincipalDue] : [],
          )
          .sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
        const nextMilestone = portfolio.transactions
          .flatMap((row) =>
            row.nextMilestone
              ? [{ ...row.nextMilestone, reference: row.reference }]
              : [],
          )
          .sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
        return (
          <div className="flex flex-col gap-12">
            <div className="flex flex-col gap-8">
              <Headline
                figure={
                  <>
                    <MoneyFigure
                      kobo={portfolio.outstandingPrincipalKobo}
                      style="summary"
                    />{" "}
                    owed
                  </>
                }
                context={
                  nextDue
                    ? `To your investors. The next repayment is due ${formatDate(nextDue.dueOn)}.`
                    : "Nothing is owed to your investors."
                }
              />
              <StatStrip>
                <Stat
                  label="Next repayment"
                  figure={
                    nextDue ? (
                      <MoneyFigure kobo={nextDue.amountKobo} style="summary" />
                    ) : (
                      "-"
                    )
                  }
                  context={
                    nextDue ? `Due ${formatDate(nextDue.dueOn)}` : "Nothing due"
                  }
                />
                <Stat
                  label="Next milestone"
                  figure={
                    nextMilestone ? formatDate(nextMilestone.dueOn) : "None"
                  }
                  context={
                    nextMilestone
                      ? `${nextMilestone.title}, ${nextMilestone.reference}`
                      : "Every milestone is complete"
                  }
                />
                <Stat
                  label="Open risks"
                  figure={portfolio.openAlerts}
                  context={plural(
                    portfolio.actions.length,
                    "action for you",
                    "actions for you",
                  )}
                />
              </StatStrip>
            </div>
            <Section
              title="Actions you are responsible for"
              link={{ href: "/investee/alerts", label: "Alerts" }}
            >
              {portfolio.actions.length === 0 ? (
                <Card>
                  <p className="text-body text-muted-foreground">
                    Nothing is waiting on you. Prudent&apos;s recommendations
                    for your business appear here with their due dates.
                  </p>
                </Card>
              ) : (
                <ul className="flex flex-col gap-2">
                  {portfolio.actions.map((action) => (
                    <li key={action.id}>
                      <RecommendationCard
                        recommendation={action}
                        canComplete={false}
                        footer={
                          <Link
                            href={`/investee/transactions/${action.transaction.id}?tab=risks`}
                            className="-my-2.5 w-fit py-2.5 text-caption text-brand hover:underline"
                          >
                            {action.transaction.reference} ·{" "}
                            {action.transaction.title}
                          </Link>
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            <ProcurementByDeal
              portfolio={portfolio}
              question="Am I on track?"
              withSold
            />
            <div className="grid gap-6 lg:grid-cols-2">
              <OwedByDueDate portfolio={portfolio} />
              <StockWorth portfolio={portfolio} />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <MilestoneTimeline portfolio={portfolio} />
              <WhoCanSee />
            </div>
            <Section title="Transactions">
              <TransactionsTable
                rows={portfolio.transactions}
                getRowLink={(row) => (
                  <Link href={`/investee/transactions/${row.id}`} />
                )}
                columns={[
                  {
                    key: "title",
                    header: "Transaction",
                    onPhone: "title",
                    cell: transactionCell,
                  },
                  {
                    key: "procured",
                    header: "Procured against plan",
                    onPhone: "detail",
                    cell: procured,
                  },
                  {
                    key: "milestone",
                    header: "Next milestone",
                    onPhone: "detail",
                    cell: (row) =>
                      row.nextMilestone
                        ? `${row.nextMilestone.title}, ${formatDate(row.nextMilestone.dueOn)}`
                        : "All complete",
                  },
                  {
                    key: "alerts",
                    header: "Risks",
                    onPhone: "detail",
                    cell: alertsCell,
                  },
                  {
                    key: "owed",
                    header: "Owed",
                    align: "end",
                    onPhone: "figure",
                    cell: (row) => (
                      <MoneyFigure
                        kobo={row.outstandingPrincipalKobo}
                        style="detail"
                      />
                    ),
                  },
                ]}
              />
            </Section>
          </div>
        );
      }}
    </WithPortfolio>
  );
}
