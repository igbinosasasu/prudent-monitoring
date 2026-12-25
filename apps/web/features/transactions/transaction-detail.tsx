"use client";

import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { ErrorState } from "@prudent/ui/components/error-state";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { PageTab, PageTabs } from "@prudent/ui/components/page-tabs";
import {
  DetailsSkeleton,
  HeaderSkeleton,
  Skeleton,
  StatStripSkeleton,
} from "@prudent/ui/components/skeleton";
import { Stat, StatStrip } from "@prudent/ui/components/stat-strip";
import {
  formatDate,
  formatPercent,
  formatTonnes,
} from "@prudent/ui/lib/format";
import { CircleCheck, Lock, Pencil } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CoverMeter } from "@prudent/ui/components/cover-meter";
import { isNotFound } from "@/features/api-errors/api-problem";
import { MonitoringTab } from "@/features/reports/monitoring-tab";
import { MoneyTab } from "@/features/repayments/money-tab";
import { AlertList } from "@/features/risks/alert-list";
import { coverReading } from "@/features/risks/cover-reading";
import { NotFound } from "@/features/not-found/not-found";
import type { Portal } from "@/features/session/portals";
import { TransactionStatus } from "./status-filter";
import {
  useTransaction,
  type TransactionDetail as Detail,
} from "./transactions-queries";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "monitoring", label: "Monitoring" },
  { value: "money", label: "Money" },
  { value: "risks", label: "Risks" },
] as const;
type Tab = (typeof TABS)[number]["value"];

function tabFrom(value: string | null): Tab {
  return TABS.find((tab) => tab.value === value)?.value ?? "overview";
}

const MILESTONE_STATES: Record<
  Detail["milestones"][number]["state"],
  { label: string; variant: BadgeVariant }
> = {
  completed: { label: "Completed", variant: "success" },
  upcoming: { label: "Upcoming", variant: "neutral" },
  overdue: { label: "Overdue", variant: "destructive" },
};

export function TransactionDetail({
  portal,
  id,
}: {
  portal: Portal;
  id: string;
}) {
  const transaction = useTransaction(id);
  const tab = tabFrom(useSearchParams().get("tab"));

  if (transaction.isPending) {
    return (
      <div className="flex flex-col gap-8" aria-busy="true">
        <HeaderSkeleton />
        <StatStripSkeleton />
        <div className="flex h-10 items-center gap-6 border-b">
          {[0, 1, 2, 3].map((tab) => (
            <Skeleton key={tab} className="h-4 w-20 rounded-inner" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <DetailsSkeleton rows={5} />
          <DetailsSkeleton rows={5} />
        </div>
      </div>
    );
  }
  if (transaction.isError) {
    if (isNotFound(transaction.error)) {
      return (
        <NotFound
          title="Transaction not found"
          description="It does not exist, or it is not one you can see."
          back={{
            href: transactionsHref(portal),
            label: "Back to transactions",
          }}
        />
      );
    }
    return (
      <Card>
        <ErrorState
          title="This transaction could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => transaction.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const detail = transaction.data;
  const { monitoring } = detail;
  const nextMilestone = detail.milestones.find(
    (milestone) => milestone.state !== "completed",
  );

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-2">
        <Link
          href={transactionsHref(portal)}
          className="-my-2.5 w-fit py-2.5 text-label text-muted-foreground hover:text-foreground"
        >
          Transactions
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-page-title">{detail.title}</h1>
              <TransactionStatus
                status={detail.status}
                completedAt={detail.completedAt}
              />
            </div>
            <p className="text-body text-muted-foreground">
              {detail.reference} · {detail.investee.name} ·{" "}
              {detail.commodity.name} · {detail.location}
            </p>
          </div>
          {portal === "prudent" &&
            detail.status === "active" &&
            (detail.termsLocked ? (
              <p className="flex max-w-xs items-center gap-2 text-caption text-muted-foreground">
                <Lock aria-hidden className="size-4 shrink-0" />
                Terms fixed: a report has been published.
              </p>
            ) : (
              <Button
                variant="secondary"
                className="self-start"
                render={
                  <Link href={`/prudent/transactions/${detail.id}/edit`} />
                }
              >
                <Pencil aria-hidden className="size-4" />
                Edit terms
              </Button>
            ))}
        </div>
        {detail.status === "completed" && (
          <p className="flex items-start gap-2 rounded-inner bg-secondary px-4 py-3 text-body">
            <CircleCheck
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-success"
            />
            Every investment is closed, so this transaction is completed. It can
            still be read, but it takes no new reports, repayments,
            recommendations or changes to its terms.
          </p>
        )}
      </header>

      <StatStrip>
        <Stat
          label="Outstanding"
          figure={
            <MoneyFigure
              kobo={detail.outstandingPrincipalKobo}
              style="summary"
            />
          }
          context={
            portal === "investor"
              ? "Your principal still owed"
              : "Principal still owed to investors"
          }
        />
        <Stat
          label="Procured against plan"
          figure={
            monitoring.procuredVolumeKg === null
              ? "-"
              : `${formatTonnes(monitoring.procuredVolumeKg)} of ${formatTonnes(monitoring.plannedVolumeKg)}`
          }
          context={
            monitoring.shortfallBps === null
              ? "No report has been published yet"
              : monitoring.shortfallBps === 0
                ? "On plan"
                : `${formatPercent(monitoring.shortfallBps)} behind plan, alert at ${formatPercent(monitoring.shortfallThresholdBps)}`
          }
        />
        <Stat
          label="Stock cover"
          figure={<CoverMeter cover={coverReading(monitoring.cover)} />}
          context={
            monitoring.cover.known && monitoring.price
              ? `Unsold stock at the ${formatDate(monitoring.price.observedOn)} price against what is owed${monitoring.price.outOfDate ? "; that price is out of date" : ""}`
              : null
          }
        />
        <Stat
          label="Next milestone"
          figure={nextMilestone ? formatDate(nextMilestone.dueOn) : "None"}
          context={
            nextMilestone ? nextMilestone.title : "Every milestone is complete"
          }
        />
      </StatStrip>

      <div className="flex flex-col gap-6">
        <PageTabs label="Transaction sections">
          {TABS.map((item) => (
            <PageTab
              key={item.value}
              current={tab === item.value}
              render={
                <Link
                  href={
                    item.value === "overview"
                      ? `/${portal}/transactions/${id}`
                      : `/${portal}/transactions/${id}?tab=${item.value}`
                  }
                  scroll={false}
                />
              }
            >
              {item.label}
            </PageTab>
          ))}
        </PageTabs>
        {tab === "overview" && <OverviewTab detail={detail} />}
        {tab === "monitoring" && (
          <MonitoringTab
            portal={portal}
            transactionId={id}
            completed={detail.status === "completed"}
          />
        )}
        {tab === "money" && <MoneyTab detail={detail} portal={portal} />}
        {tab === "risks" && <AlertList portal={portal} transactionId={id} />}
      </div>
    </div>
  );
}

function OverviewTab({ detail }: { detail: Detail }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <div className="flex flex-col gap-5">
          <h2 className="text-section-title">Activity</h2>
          <p className="text-body whitespace-pre-line">{detail.activity}</p>
          <KeyValueList
            rows={[
              { label: "Commodity", value: detail.commodity.name },
              { label: "Location", value: detail.location },
              { label: "Starts", value: formatDate(detail.startsOn) },
              { label: "Ends", value: formatDate(detail.endsOn) },
            ]}
          />
        </div>
      </Card>
      <Card>
        <div className="flex flex-col gap-5">
          <h2 className="text-section-title">Terms</h2>
          <KeyValueList
            rows={[
              {
                label: "Planned volume",
                value: formatTonnes(detail.plannedVolumeKg),
              },
              {
                label: "Procurement price per tonne",
                value: priceOrDash(detail.procurementPriceKoboPerTonne),
              },
              {
                label: "Projected sale price per tonne",
                value: priceOrDash(detail.projectedSalePriceKoboPerTonne),
              },
              {
                label: "Shortfall alert at",
                value: `${formatPercent(detail.shortfallThresholdBps)} behind plan`,
              },
              {
                label: "Terms",
                value: detail.termsLocked
                  ? "Fixed: a report has been published"
                  : "Can change until the first report is published",
              },
            ]}
          />
        </div>
      </Card>
      <Card className="lg:col-span-2">
        <div className="flex flex-col gap-5">
          <h2 className="text-section-title">Milestones</h2>
          <ol className="flex flex-col divide-y">
            {detail.milestones.map((milestone) => {
              const state = MILESTONE_STATES[milestone.state];
              return (
                <li
                  key={milestone.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex items-baseline gap-3 text-body">
                    <span className="text-muted-foreground tabular-nums">
                      {milestone.position}
                    </span>
                    {milestone.title}
                  </span>
                  <span className="flex items-center gap-3 text-body text-muted-foreground tabular-nums">
                    {milestone.completedOn
                      ? `Completed ${formatDate(milestone.completedOn)}`
                      : `Due ${formatDate(milestone.dueOn)}`}
                    <Badge variant={state.variant}>{state.label}</Badge>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </Card>
    </div>
  );
}

// Prudent's home is a dashboard; its full list lives under /transactions.
function transactionsHref(portal: Portal): string {
  return portal === "prudent" ? "/prudent/transactions" : `/${portal}`;
}

function priceOrDash(kobo: number | null) {
  return kobo === null ? "Not set" : <MoneyFigure kobo={kobo} style="detail" />;
}
