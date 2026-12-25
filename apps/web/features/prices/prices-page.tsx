"use client";

import { lagosToday, nairaToKobo } from "@prudent/domain";
import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { PageHeader } from "@prudent/ui/components/page-header";
import { PriceChart } from "@prudent/ui/components/price-chart";
import { PriceOriginBadge } from "@prudent/ui/components/price-origin-badge";
import { useToast } from "@prudent/ui/components/toaster";
import { DetailsSkeleton, Skeleton } from "@prudent/ui/components/skeleton";
import { AmountField } from "@prudent/ui/components/amount-field";
import { TextField } from "@prudent/ui/components/text-field";
import { formatDate, formatMonth } from "@prudent/ui/lib/format";
import { cn } from "@prudent/ui/lib/utils";
import { Plus, RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { nairaWords } from "@/features/forms/naira-words";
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
  const refresh = useRefreshPrices();
  const toast = useToast();

  async function handleRefresh() {
    try {
      toast.add(refreshToast(await refresh.mutateAsync()));
    } catch (error) {
      toast.add({
        type: "error",
        title: "Prices could not be refreshed",
        description: apiProblem(error).message,
      });
    }
  }

  return (
    <div className="flex flex-col gap-10">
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
      {prices.isPending ? (
        <div aria-busy="true" className="flex flex-col gap-10">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((card) => (
              <DetailsSkeleton key={card} rows={4} />
            ))}
          </div>
          <Skeleton className="h-72 w-full rounded-card" />
        </div>
      ) : prices.isError ? (
        <Card>
          <ErrorState
            title="Prices could not be loaded"
            description="The connection to Prudent Monitoring failed. Check your connection, then try again."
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
          <PriceCards entries={prices.data} portal={portal} />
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

// Live feeds first, since they need no explanation and change on their own.
function PriceCards({
  entries,
  portal,
}: {
  entries: CommodityPrices[];
  portal: Portal;
}) {
  const ordered = [...entries].sort(
    (a, b) => Number(b.feed !== null) - Number(a.feed !== null),
  );
  // Three cards share a row on wide screens; on medium screens the first spans
  // both columns so an odd count leaves no hole.
  const odd = ordered.length % 2 === 1 && ordered.length > 1;
  return (
    <div
      className={cn(
        "grid gap-4",
        ordered.length > 1 && "md:grid-cols-2",
        ordered.length >= 3 && "xl:grid-cols-3",
      )}
    >
      {ordered.map((entry, index) => (
        <PriceCard
          key={entry.commodity.id}
          entry={entry}
          portal={portal}
          className={cn(
            odd && index === 0 && "md:col-span-2",
            odd && index === 0 && ordered.length === 3 && "xl:col-span-1",
          )}
        />
      ))}
    </div>
  );
}

/** Why a commodity has no live feed, in one plain line, keyed by its slug. */
const NO_FEED_REASONS: Record<string, string> = {
  sesame:
    "No free public sesame price feed was found, so Prudent records quotes by hand.",
  lithium:
    "The IMF lithium price is for 99% pure metal, not the product in this deal, so Prudent records quotes by hand.",
};

const OUTCOME_WORDS = {
  updated: "new figures stored",
  unchanged: "no change since the last fetch",
  failed: "failed, the last price stays in use",
} as const;

/** What a refresh did, one line per source, as a toast. */
function refreshToast(result: RefreshResult) {
  if (!result.ran) {
    return {
      type: "info",
      title: "A refresh is already running",
      description: "Its prices appear here when it finishes.",
    };
  }
  if (result.outcomes.length === 0) {
    return {
      type: "info",
      title: "Nothing to fetch",
      description: "No commodity has an outside price source.",
    };
  }
  const failed = result.outcomes.some((outcome) => outcome.status === "failed");
  return {
    type: failed ? "error" : "success",
    title: failed ? "Some prices could not be fetched" : "Prices checked",
    description: result.outcomes
      .map(
        (outcome) =>
          `${outcome.subject} from ${outcome.sourceName}: ${OUTCOME_WORDS[outcome.status]}${outcome.problem ? ` (${outcome.problem})` : ""}.`,
      )
      .join("\n"),
  };
}

function PriceCard({
  entry,
  portal,
  className,
}: {
  entry: CommodityPrices;
  portal: Portal;
  className?: string;
}) {
  const [recording, setRecording] = useState(false);
  const { commodity, price, feed } = entry;
  const canRecord = portal === "prudent" && feed === null;

  const noFeedReason = feed === null && NO_FEED_REASONS[commodity.slug];
  return (
    <Card className={cn("flex flex-col gap-5", className)}>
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
      {noFeedReason && (
        <p className="mt-auto border-t pt-4 text-caption text-muted-foreground">
          {noFeedReason}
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

const RECENT_MONTHS = 6;

export function PriceHistory({ entry }: { entry: CommodityPrices }) {
  const [showAll, setShowAll] = useState(false);
  const points = entry.history;
  const currency = points.at(-1)?.currency ?? "USD";
  const newestFirst = [...points].reverse();
  const rows = showAll ? newestFirst : newestFirst.slice(0, RECENT_MONTHS);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-section-title">
          {entry.commodity.name} price history
        </h2>
        <p className="text-body text-muted-foreground">
          Monthly averages from {entry.feed?.sourceName ?? "the source"}, in{" "}
          {currency} per tonne, dated at the end of each month. The table below
          gives the same figures.
        </p>
      </div>
      <Card>
        <PriceChart
          points={points.map((point) => ({
            label: formatMonth(point.observedOn),
            value: point.amountMinor / 100,
          }))}
          formatValue={(value) =>
            formatSourceAmount(Math.round(value * 100), currency)
          }
          formatAxis={(value) => value.toLocaleString("en-GB")}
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
      {newestFirst.length > RECENT_MONTHS && (
        <Button
          variant="secondary"
          className="self-start"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? `Show the latest ${RECENT_MONTHS} months`
            : `Show all ${newestFirst.length} months`}
        </Button>
      )}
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
      <AmountField
        label="Price per tonne (₦)"
        unit="naira"
        value={amount}
        reading={nairaWords(amount)}
        error={form.errors.koboPerTonne}
        help="The quoted price for one tonne, for example 1,400,000."
        onValueChange={setAmount}
      />
      <DateField
        label="Price date"
        max={today}
        value={observedOn}
        error={form.errors.observedOn}
        onChange={(value) => setObservedOn(value)}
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
