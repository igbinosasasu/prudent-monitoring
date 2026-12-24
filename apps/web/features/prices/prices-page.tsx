"use client";

import { lagosToday, nairaToKobo } from "@prudent/domain";
import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { LineChart } from "@prudent/ui/components/line-chart";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { PageHeader } from "@prudent/ui/components/page-header";
import { PriceOriginBadge } from "@prudent/ui/components/price-origin-badge";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { TextField } from "@prudent/ui/components/text-field";
import { formatDate } from "@prudent/ui/lib/format";
import { Plus, RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { FormPanel, useFormState } from "@/features/forms/form-panel";
import type { Portal } from "@/features/session/portals";
import {
  formatAge,
  formatMoment,
  formatRate,
  formatSourceAmount,
  outOfDateNotice,
  RateAttribution,
} from "./price-words";
import {
  usePrices,
  useRecordPrice,
  useRefreshPrices,
  type CommodityPrices,
  type CurrentPrice,
  type RefreshResult,
} from "./prices-queries";

export function PricesPage({ portal }: { portal: Portal }) {
  const prices = usePrices();
  const [refreshed, setRefreshed] = useState<RefreshResult | null>(null);
  const [refreshProblem, setRefreshProblem] = useState<string | null>(null);
  const refresh = useRefreshPrices();

  async function handleRefresh() {
    setRefreshed(null);
    setRefreshProblem(null);
    try {
      setRefreshed(await refresh.mutateAsync());
    } catch (error) {
      setRefreshProblem(apiProblem(error).message);
    }
  }

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <PageHeader
          title="Prices"
          description={
            portal === "prudent"
              ? "Market prices per tonne in naira, where each came from and how old it is."
              : "Market prices per tonne for the commodities in your transactions."
          }
          action={
            portal === "prudent" && (
              <Button
                variant="secondary"
                disabled={refresh.isPending}
                onClick={() => void handleRefresh()}
              >
                <RefreshCw aria-hidden className="size-4" />
                {refresh.isPending ? "Refreshing" : "Refresh now"}
              </Button>
            )
          }
        />
        <div role="status" className="flex flex-col gap-1">
          {refreshed && <RefreshReport result={refreshed} />}
          {refreshProblem && (
            <p className="text-body text-destructive">{refreshProblem}</p>
          )}
        </div>
      </div>
      {prices.isPending ? (
        <Skeleton className="h-80 w-full rounded-card" />
      ) : prices.isError ? (
        <Card>
          <ErrorState
            title="Prices could not be loaded"
            description="The connection to Prudent failed. Check your connection, then try again."
            action={
              <Button variant="secondary" onClick={() => prices.refetch()}>
                Try again
              </Button>
            }
          />
        </Card>
      ) : prices.data.length === 0 ? (
        <Card>
          <EmptyState
            title="No prices to show"
            description="Prices appear here for the commodities in your transactions once Prudent records one."
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {prices.data.map((entry) => (
              <PriceCard
                key={entry.commodity.id}
                entry={entry}
                portal={portal}
              />
            ))}
          </div>
          {prices.data
            .filter((entry) => entry.feed && entry.history.length > 1)
            .map((entry) => (
              <PriceHistory key={entry.commodity.id} entry={entry} />
            ))}
        </>
      )}
    </div>
  );
}

const OUTCOME_WORDS = {
  updated: "new figures stored",
  unchanged: "no change since the last fetch",
  failed: "failed, the last price stays in use",
} as const;

function RefreshReport({ result }: { result: RefreshResult }) {
  if (!result.ran) {
    return (
      <p className="text-body text-muted-foreground">
        A refresh is already running. Its prices appear here when it finishes.
      </p>
    );
  }
  if (result.outcomes.length === 0) {
    return (
      <p className="text-body text-muted-foreground">
        Nothing to fetch: no commodity has an outside price source.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1 text-body">
      {result.outcomes.map((outcome) => (
        <li
          key={outcome.subject}
          className={
            outcome.status === "failed"
              ? "text-destructive"
              : "text-muted-foreground"
          }
        >
          {outcome.subject} from {outcome.sourceName}:{" "}
          {OUTCOME_WORDS[outcome.status]}
          {outcome.problem ? ` (${outcome.problem})` : ""}.
        </li>
      ))}
    </ul>
  );
}

function PriceCard({
  entry,
  portal,
}: {
  entry: CommodityPrices;
  portal: Portal;
}) {
  const [recording, setRecording] = useState(false);
  const { commodity, price, feed } = entry;
  const canRecord = portal === "prudent" && feed === null;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <h2 className="text-section-title">{commodity.name}</h2>
          {price && (
            <PriceOriginBadge
              origin={price.origin}
              source={price.sourceName}
              age={formatAge(price.ageDays)}
            />
          )}
        </div>
        {canRecord && (
          <Button variant="secondary" onClick={() => setRecording(true)}>
            <Plus aria-hidden className="size-4" />
            Record a price
          </Button>
        )}
      </div>
      {price ? (
        <PriceDetails price={price} />
      ) : (
        <p className="text-body text-muted-foreground">
          {missingReason(entry)}
        </p>
      )}
      {canRecord && (
        <RecordPricePanel
          commodity={commodity}
          open={recording}
          onOpenChange={setRecording}
        />
      )}
    </Card>
  );
}

function missingReason(entry: CommodityPrices): string {
  if (entry.missing === "no_rate") {
    return "The source's price is stored, but no exchange rate has been fetched yet, so it cannot be shown in naira. Stock cover waits for it.";
  }
  return entry.feed
    ? `No price has been fetched from ${entry.feed.sourceName} yet. The system tries when it starts and every hour; until a fetch succeeds, stock cover cannot be worked out.`
    : `No price has been recorded for ${entry.commodity.name} yet. Prudent records it by hand; until then, stock cover cannot be worked out.`;
}

function PriceDetails({ price }: { price: CurrentPrice }) {
  const notice = outOfDateNotice(price);
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-baseline gap-2">
        <MoneyFigure
          kobo={price.koboPerTonne}
          style="detail"
          className="text-figure"
        />
        <span className="text-body text-muted-foreground">per tonne</span>
      </p>
      {notice && (
        <div className="flex flex-col items-start gap-1.5">
          <Badge variant="warning">Out of date</Badge>
          <p className="text-body text-muted-foreground">{notice}</p>
        </div>
      )}
      <KeyValueList
        rows={[
          ...(price.rate
            ? [
                {
                  label: "Original price",
                  value: `${formatSourceAmount(price.amountMinor, price.currency)} per tonne`,
                },
                {
                  label: "Exchange rate",
                  value: (
                    <span className="flex flex-col items-end">
                      <span>
                        {formatRate(price.rate.nairaPerUnit)} per{" "}
                        {price.currency}, {formatDate(price.rate.observedOn)}
                      </span>
                      <RateAttribution />
                    </span>
                  ),
                },
              ]
            : []),
          {
            label: "Source",
            value: price.sourceUrl ? (
              <a
                href={price.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-brand underline-offset-4 hover:underline"
              >
                {price.sourceName}
              </a>
            ) : (
              price.sourceName
            ),
          },
          { label: "Price date", value: formatDate(price.observedOn) },
          { label: "Last updated", value: formatMoment(price.fetchedAt) },
        ]}
      />
    </div>
  );
}

function PriceHistory({ entry }: { entry: CommodityPrices }) {
  const points = entry.history;
  const currency = points.at(-1)?.currency ?? "USD";
  const rows = [...points].reverse();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-section-title">
          {entry.commodity.name} price history
        </h2>
        <p className="text-body text-muted-foreground">
          Monthly averages from {entry.feed?.sourceName ?? "the source"}, in{" "}
          {currency} per tonne, dated at the end of each month. The table below
          gives every figure.
        </p>
      </div>
      <Card>
        <LineChart
          points={points.map((point) => ({
            label: formatDate(point.observedOn),
            value: point.amountMinor / 100,
          }))}
          formatValue={(value) => value.toLocaleString("en-GB")}
        />
      </Card>
      <DataTable
        caption={`${entry.commodity.name} monthly prices in ${currency} per tonne, newest first`}
        rows={rows}
        getRowKey={(row) => row.observedOn}
        columns={[
          {
            key: "month",
            header: "Month ending",
            onPhone: "title",
            cell: (row) => formatDate(row.observedOn),
          },
          {
            key: "price",
            header: "Price per tonne",
            align: "end",
            onPhone: "figure",
            cell: (row) => formatSourceAmount(row.amountMinor, row.currency),
          },
        ]}
      />
    </section>
  );
}

function RecordPricePanel({
  commodity,
  open,
  onOpenChange,
}: {
  commodity: CommodityPrices["commodity"];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const record = useRecordPrice(commodity.id);
  const today = lagosToday(new Date());
  const [amount, setAmount] = useState("");
  const [observedOn, setObservedOn] = useState(today);
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [formRef, form] = useFormState();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const parsed = nairaToKobo(amount);
    if (!parsed.ok) found.koboPerTonne = parsed.problem;
    else if (parsed.value === 0)
      found.koboPerTonne = "Enter a price above zero.";
    if (observedOn === "") found.observedOn = "Choose the date of the price.";
    if (sourceName.trim() === "")
      found.sourceName = "Name where the price came from.";
    const link = sourceUrl.trim();
    if (link !== "" && !(URL.canParse(link) && link.startsWith("https://"))) {
      found.sourceUrl =
        "Enter a full link starting with https://, or leave it empty.";
    }
    if (!form.check(found) || !parsed.ok) return;
    await form.send(async () => {
      await record.mutateAsync({
        koboPerTonne: parsed.value,
        observedOn,
        sourceName: sourceName.trim(),
        sourceUrl: link === "" ? null : link,
      });
      setAmount("");
      setSourceName("");
      setSourceUrl("");
      onOpenChange(false);
    });
  }

  return (
    <FormPanel
      id={`price-form-${commodity.slug}`}
      title={`Record a ${commodity.name.toLowerCase()} price`}
      description="Shown as Recorded, with its source and date. A price is never edited: a correction is a newer price."
      submitLabel="Record price"
      pending={record.isPending}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={handleSubmit}
      form={form}
      formRef={formRef}
    >
      <TextField
        label="Price per tonne, naira"
        inputMode="decimal"
        value={amount}
        error={form.errors.koboPerTonne}
        onChange={(event) => setAmount(event.target.value)}
      />
      <TextField
        label="Price date"
        type="date"
        max={today}
        value={observedOn}
        error={form.errors.observedOn}
        onChange={(event) => setObservedOn(event.target.value)}
      />
      <TextField
        label="Source"
        maxLength={200}
        value={sourceName}
        error={form.errors.sourceName}
        help="Who published or quoted the price, such as a market survey or a buyer."
        onChange={(event) => setSourceName(event.target.value)}
      />
      <TextField
        label="Link, optional"
        type="url"
        inputMode="url"
        maxLength={2000}
        value={sourceUrl}
        error={form.errors.sourceUrl}
        help="An https link where the price can be checked."
        onChange={(event) => setSourceUrl(event.target.value)}
      />
    </FormPanel>
  );
}
