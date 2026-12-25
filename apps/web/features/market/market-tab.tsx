"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Card } from "@prudent/ui/components/card";
import { BarChart, ChartCard, ChartTable } from "@prudent/ui/components/charts";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { PriceOriginBadge } from "@prudent/ui/components/price-origin-badge";
import {
  formatCover,
  formatPercent,
  formatTonnes,
} from "@prudent/ui/lib/format";
import { formatNaira } from "@prudent/ui/lib/money";
import {
  formatAge,
  formatRate,
  formatSourceAmount,
  outOfDateNotice,
  RateAttribution,
} from "@/features/prices/price-words";
import { PriceHistory } from "@/features/prices/prices-page";
import { usePrices } from "@/features/prices/prices-queries";
import { coverUnknownSentence } from "@/features/risks/cover-reading";
import type { TransactionDetail } from "@/features/transactions/transactions-queries";

type Earnings = TransactionDetail["market"]["earnings"]["plan"];
type EarningsReason = Extract<Earnings, { known: false }>["reason"];

const EARNINGS_REASONS: Record<EarningsReason, string> = {
  no_procurement_price:
    "No procurement price is set, so the profit cannot be worked out.",
  no_projected_price: "No projected selling price is set.",
  no_published_report:
    "No report has been published, so what has been procured is not known yet.",
  nothing_procured: "Nothing has been procured yet.",
  no_price: "No market price in naira yet.",
};

const money = (kobo: number) => formatNaira(kobo, "detail");
const moneyAxis = (kobo: number) => formatNaira(kobo, "summary");

/** Today's market price against the deal's own prices, in figures and charts. */
export function MarketTab({ detail }: { detail: TransactionDetail }) {
  const price = detail.monitoring.price;
  const simulated = price?.origin === "simulated";
  const today = simulated ? "Today (simulated)" : "Today";
  return (
    <div className="flex flex-col gap-6">
      <MarketCard detail={detail} />
      <div className="grid gap-6 lg:grid-cols-2">
        <PriceAgainstPlan detail={detail} today={today} />
        <Earnings detail={detail} today={today} />
      </div>
      <CoverUnderFalls detail={detail} simulated={simulated} />
      <FeedHistory commodityId={detail.commodity.id} />
    </div>
  );
}

function PriceAgainstPlan({
  detail,
  today,
}: {
  detail: TransactionDetail;
  today: string;
}) {
  const rows = [
    { label: "Procurement", kobo: detail.procurementPriceKoboPerTonne },
    { label: today, kobo: detail.monitoring.price?.koboPerTonne ?? null },
    { label: "Projected", kobo: detail.projectedSalePriceKoboPerTonne },
    // The API leaves break-even out for an investor.
    {
      label: "Break-even",
      kobo: detail.market.breakEven?.koboPerTonne ?? null,
    },
  ].flatMap((row) => (row.kobo === null ? [] : [{ ...row, kobo: row.kobo }]));
  return (
    <ChartCard
      question="Is today's price above what we planned?"
      description="Per tonne. Break-even is the price at which the unsold stock covers what is owed."
      empty={
        detail.monitoring.price === null
          ? "No market price in naira yet, so there is nothing to compare."
          : null
      }
      table={
        <ChartTable
          caption="Prices per tonne"
          rows={rows}
          category={{ header: "Price", cell: (row) => row.label }}
          columns={[{ header: "Per tonne", cell: (row) => money(row.kobo) }]}
        />
      }
    >
      <BarChart
        rows={rows}
        category={(row) => row.label}
        series={[
          {
            key: "price",
            label: "Per tonne",
            tone: "first",
            value: (row) => row.kobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

function Earnings({
  detail,
  today,
}: {
  detail: TransactionDetail;
  today: string;
}) {
  const { plan, today: atToday } = detail.market.earnings;
  const all = [
    { label: "Plan", earnings: plan },
    { label: today, earnings: atToday },
  ];
  const rows = all.flatMap(({ label, earnings }) =>
    earnings.known ? [{ label, ...earnings }] : [],
  );
  const missing = all.flatMap(({ label, earnings }) =>
    earnings.known ? [] : [`${label}: ${EARNINGS_REASONS[earnings.reason]}`],
  );
  return (
    <ChartCard
      question="What would this deal earn at today's price?"
      description="The plan sells the planned volume at the projected price; today sells what has been procured at today's price. Both are before transport, storage and other costs."
      empty={
        !plan.known && !atToday.known ? EARNINGS_REASONS[plan.reason] : null
      }
      table={
        <>
          <ChartTable
            caption="Estimated profit before costs"
            rows={rows}
            category={{ header: "Case", cell: (row) => row.label }}
            columns={[
              { header: "Volume", cell: (row) => formatTonnes(row.volumeKg) },
              {
                header: "Selling price",
                cell: (row) => money(row.sellKoboPerTonne),
              },
              { header: "Profit", cell: (row) => money(row.profitKobo) },
              {
                header: "Of procurement",
                cell: (row) => formatPercent(row.profitBps),
              },
            ]}
          />
          {missing.map((line) => (
            <p key={line} className="mt-2 text-muted-foreground">
              {line}
            </p>
          ))}
        </>
      }
    >
      <BarChart
        rows={rows}
        category={(row) => row.label}
        series={[
          {
            key: "profit",
            label: "Profit before costs",
            tone: "first",
            value: (row) => row.profitKobo,
          },
        ]}
        format={money}
        formatAxis={moneyAxis}
      />
    </ChartCard>
  );
}

const FALL_LABELS = ["Today", "10% lower", "20% lower"];

function CoverUnderFalls({
  detail,
  simulated,
}: {
  detail: TransactionDetail;
  simulated: boolean;
}) {
  const rows = detail.market.coverUnderFalls.flatMap((fall, index) =>
    fall.cover.known && fall.priceKoboPerTonne !== null
      ? [
          {
            label: FALL_LABELS[index] ?? formatPercent(fall.fallBps),
            price: fall.priceKoboPerTonne,
            cover: fall.cover.coverHundredths,
          },
        ]
      : [],
  );
  const first = detail.market.coverUnderFalls[0]?.cover;
  return (
    <ChartCard
      question="What if the price falls?"
      reference="Cover of 1.00: the stock would just repay what is owed"
      description={`Stock cover is the unsold stock's value against what is owed: below 1.00 it would not repay the principal. ${simulated ? "Today's price is simulated, not a market quote." : ""}`.trim()}
      empty={first && !first.known ? coverUnknownSentence(first.reason) : null}
      table={
        <ChartTable
          caption="Stock cover if the price falls"
          rows={rows}
          category={{ header: "Price", cell: (row) => row.label }}
          columns={[
            { header: "Per tonne", cell: (row) => money(row.price) },
            { header: "Cover", cell: (row) => formatCover(row.cover) },
          ]}
        />
      }
    >
      <BarChart
        rows={rows}
        category={(row) => row.label}
        series={[
          {
            key: "cover",
            label: "Stock cover",
            tone: "first",
            value: (row) => row.cover,
          },
        ]}
        format={formatCover}
        reference={100}
      />
    </ChartCard>
  );
}

/** The commodity's monthly history, where a live feed gives one. */
function FeedHistory({ commodityId }: { commodityId: string }) {
  const prices = usePrices();
  const entry = prices.data?.find((item) => item.commodity.id === commodityId);
  if (!entry?.feed || entry.history.length < 2) return null;
  return <PriceHistory entry={entry} />;
}

/** Today's price against the transaction's own prices; each line only when its inputs exist. */
function MarketCard({ detail }: { detail: TransactionDetail }) {
  const price = detail.monitoring.price;
  const { estimatedMargin, breakEven } = detail.market;
  const perTonne = (kobo: number) => (
    <>
      <MoneyFigure kobo={kobo} style="detail" /> per tonne
    </>
  );
  const rows = [
    ...(price
      ? [
          {
            label: "Current price",
            value: (
              <span className="flex flex-col items-end gap-1">
                <span>{perTonne(price.koboPerTonne)}</span>
                <PriceOriginBadge
                  origin={price.origin}
                  source={price.sourceName}
                  age={formatAge(price.ageDays)}
                />
                {price.rate && (
                  <span className="flex flex-col items-end text-caption text-muted-foreground">
                    <span>
                      {formatSourceAmount(price.amountMinor, price.currency)} at{" "}
                      {formatRate(price.rate.nairaPerUnit)} per {price.currency}
                    </span>
                    <RateAttribution />
                  </span>
                )}
              </span>
            ),
          },
        ]
      : []),
    ...(detail.procurementPriceKoboPerTonne === null
      ? []
      : [
          {
            label: "Procurement price",
            value: perTonne(detail.procurementPriceKoboPerTonne),
          },
        ]),
    ...(detail.projectedSalePriceKoboPerTonne === null
      ? []
      : [
          {
            label: "Projected selling price",
            value: perTonne(detail.projectedSalePriceKoboPerTonne),
          },
        ]),
    ...(estimatedMargin
      ? [
          {
            label: "Estimated margin at today's price",
            value: (
              <span className="flex flex-col items-end">
                <span>{perTonne(estimatedMargin.koboPerTonne)}</span>
                <span className="text-caption text-muted-foreground">
                  {formatPercent(estimatedMargin.bps)} of the procurement price,
                  an estimate
                </span>
              </span>
            ),
          },
        ]
      : []),
    ...(breakEven
      ? [
          {
            label: "Break-even price",
            value: (
              <span className="flex flex-col items-end">
                <span>{perTonne(breakEven.koboPerTonne)}</span>
                {breakEven.roomBps !== null && (
                  <span className="text-caption text-muted-foreground">
                    {breakEven.roomBps >= 0
                      ? `Today's price can fall ${formatPercent(breakEven.roomBps)} before reaching it`
                      : `Today's price is already ${formatPercent(-breakEven.roomBps)} below it`}
                  </span>
                )}
              </span>
            ),
          },
        ]
      : []),
  ];
  const notice = price && outOfDateNotice(price);

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <h2 className="text-section-title">Market</h2>
        <p className="text-body text-muted-foreground">
          Today&apos;s market price against this transaction&apos;s own prices.
          The margin is an estimate: the stock is sold later, not at
          today&apos;s price.
        </p>
      </div>
      {notice && (
        <div className="flex flex-col items-start gap-1.5">
          <Badge variant="warning">Out of date</Badge>
          <p className="text-body text-muted-foreground">{notice}</p>
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-body text-muted-foreground">
          No market price or transaction prices are recorded yet.
        </p>
      ) : (
        <KeyValueList rows={rows} />
      )}
    </Card>
  );
}
