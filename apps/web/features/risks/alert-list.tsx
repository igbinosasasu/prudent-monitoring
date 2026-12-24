"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { Skeleton } from "@prudent/ui/components/skeleton";
import {
  formatCover,
  formatDate,
  formatPercent,
  formatTonnes,
} from "@prudent/ui/lib/format";
import { formatNaira } from "@prudent/ui/lib/money";
import Link from "next/link";
import type { Portal } from "@/features/session/portals";
import { useAlerts, type Alert } from "./risks-queries";

type Figures = Alert["figures"];

/** The alert in one plain sentence, with its numbers. */
export function alertSentence(figures: Figures): string {
  switch (figures.kind) {
    case "procurement_shortfall":
      return `Procurement is ${formatPercent(figures.shortfallBps)} behind plan: ${formatTonnes(figures.procuredVolumeKg)} of ${formatTonnes(figures.plannedVolumeKg)} procured, against a ${formatPercent(figures.thresholdBps)} alert threshold.`;
    case "low_stock_cover":
      return `Unsold stock covers ${formatCover(figures.coverHundredths)} times what is owed, at ${formatNaira(figures.priceKoboPerTonne, "detail")} per tonne.`;
    case "milestone_overdue":
      return `"${figures.title}" was due ${formatDate(figures.dueOn)} and is not complete.`;
  }
}

const TITLES: Record<Figures["kind"], string> = {
  procurement_shortfall: "Procurement shortfall",
  low_stock_cover: "Low stock cover",
  milestone_overdue: "Milestone overdue",
};

function numbersOf(figures: Figures) {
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
            <MoneyFigure kobo={figures.priceKoboPerTonne} style="detail" />
          ),
        },
        {
          label: "Price source",
          value: `${figures.priceSourceName}, ${formatDate(figures.priceObservedOn)}`,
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
  }
}

export function AlertList({
  portal,
  transactionId,
}: {
  portal: Portal;
  transactionId: string;
}) {
  const alerts = useAlerts(transactionId);
  if (alerts.isPending) {
    return <Skeleton className="h-40 w-full rounded-card" />;
  }
  if (alerts.isError) {
    return (
      <Card>
        <ErrorState
          title="Risks could not be loaded"
          description="The connection to Prudent failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => alerts.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  if (alerts.data.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No risks raised"
          description="An alert appears here by itself when a published report or the calendar breaks a rule: procurement behind plan, low stock cover or an overdue milestone."
        />
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {alerts.data.map((alert) => (
        <li key={alert.id}>
          <Card>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-section-title">
                  {TITLES[alert.figures.kind]}
                </h3>
                {alert.status === "open" ? (
                  <Badge
                    variant={
                      alert.severity === "critical" ? "destructive" : "warning"
                    }
                  >
                    {alert.severity === "critical" ? "Critical" : "Warning"}
                  </Badge>
                ) : (
                  <Badge variant="outline">Resolved</Badge>
                )}
              </div>
              <p className="text-body">{alertSentence(alert.figures)}</p>
              <KeyValueList rows={numbersOf(alert.figures)} />
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
                <span>Opened {formatDate(alert.openedAt.slice(0, 10))}</span>
                {alert.resolvedAt && (
                  <span>
                    Resolved {formatDate(alert.resolvedAt.slice(0, 10))}
                  </span>
                )}
                {alert.reportVersion && (
                  <Link
                    className="text-brand hover:underline"
                    href={`/${portal}/transactions/${transactionId}/reports/${alert.reportVersion.reportId}?version=${alert.reportVersion.version}`}
                  >
                    From report version {alert.reportVersion.version}
                  </Link>
                )}
              </p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
