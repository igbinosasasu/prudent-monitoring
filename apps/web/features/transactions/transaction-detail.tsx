"use client";

import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { ErrorState } from "@prudent/ui/components/error-state";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { PageTab, PageTabs } from "@prudent/ui/components/page-tabs";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { Stat, StatStrip } from "@prudent/ui/components/stat-strip";
import {
  formatDate,
  formatPercent,
  formatTonnes,
} from "@prudent/ui/lib/format";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { isNotFound } from "@/features/api-errors/api-problem";
import { NotFound } from "@/features/not-found/not-found";
import type { Portal } from "@/features/session/portals";
import {
  useTransaction,
  type TransactionDetail as Detail,
} from "./transactions-queries";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "money", label: "Money" },
] as const;

const STATUS_LABELS: Record<Detail["status"], string> = {
  active: "Active",
  completed: "Completed",
  cancelled: "Cancelled",
};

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
  const tab = useSearchParams().get("tab") === "money" ? "money" : "overview";

  if (transaction.isPending) {
    return (
      <div className="flex flex-col gap-8" aria-busy="true">
        <Skeleton className="h-10 w-72 rounded-inner" />
        <Skeleton className="h-28 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }
  if (transaction.isError) {
    if (isNotFound(transaction.error)) {
      return (
        <NotFound
          title="Transaction not found"
          description="It does not exist, or it is not one you can see."
          back={{ href: `/${portal}`, label: "Back to transactions" }}
        />
      );
    }
    return (
      <Card>
        <ErrorState
          title="This transaction could not be loaded"
          description="The connection to Prudent failed. Check your connection, then try again."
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
  const principal = detail.investments.reduce(
    (total, investment) => total + investment.principalKobo,
    0,
  );
  const nextMilestone = detail.milestones.find(
    (milestone) => milestone.state !== "completed",
  );

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-2">
        <Link
          href={`/${portal}`}
          className="w-fit text-label text-muted-foreground hover:text-foreground"
        >
          Transactions
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-page-title">{detail.title}</h1>
          <Badge variant="outline">{STATUS_LABELS[detail.status]}</Badge>
        </div>
        <p className="text-body text-muted-foreground">
          {detail.reference} · {detail.investee.name} · {detail.commodity.name}{" "}
          · {detail.location}
        </p>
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
          label="Principal"
          figure={<MoneyFigure kobo={principal} style="summary" />}
          context={
            portal === "investor"
              ? "Your investment"
              : `From ${detail.investments.length} ${detail.investments.length === 1 ? "investor" : "investors"}`
          }
        />
        <Stat
          label="Planned volume"
          figure={formatTonnes(detail.plannedVolumeKg)}
          context={`${formatDate(detail.startsOn)} to ${formatDate(detail.endsOn)}`}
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
        {tab === "money" ? (
          <MoneyTab detail={detail} portal={portal} />
        ) : (
          <OverviewTab detail={detail} />
        )}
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

function MoneyTab({ detail, portal }: { detail: Detail; portal: Portal }) {
  return (
    <div className="flex flex-col gap-4">
      {portal === "investor" && (
        <p className="text-body text-muted-foreground">
          Only your own investment is shown. Other investors in this transaction
          are not.
        </p>
      )}
      <DataTable
        caption="Investments"
        rows={detail.investments}
        getRowKey={(row) => row.id}
        columns={[
          {
            key: "investor",
            header: "Investor",
            onPhone: "title",
            cell: (row) => (
              <span className="flex flex-col">
                <span>{row.investor.name}</span>
                <span className="text-caption text-muted-foreground">
                  Contract {formatDate(row.contractStartsOn)} to{" "}
                  {formatDate(row.contractEndsOn)}
                  {row.closed && ", closed"}
                </span>
              </span>
            ),
          },
          {
            key: "principal",
            header: "Principal",
            align: "end",
            onPhone: "detail",
            cell: (row) => (
              <MoneyFigure kobo={row.principalKobo} style="detail" />
            ),
          },
          {
            key: "repaid",
            header: "Repaid",
            align: "end",
            onPhone: "detail",
            cell: (row) => <MoneyFigure kobo={row.repaidKobo} style="detail" />,
          },
          {
            key: "due",
            header: "Due",
            onPhone: "detail",
            cell: (row) => formatDate(row.principalDueOn),
          },
          {
            key: "outstanding",
            header: "Outstanding",
            align: "end",
            onPhone: "figure",
            cell: (row) => (
              <MoneyFigure kobo={row.outstandingPrincipalKobo} style="detail" />
            ),
          },
        ]}
      />
    </div>
  );
}

function priceOrDash(kobo: number | null) {
  return kobo === null ? "Not set" : <MoneyFigure kobo={kobo} style="detail" />;
}
