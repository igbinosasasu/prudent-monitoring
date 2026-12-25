"use client";

import { lagosToday, nairaToKobo } from "@prudent/domain";
import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { AmountField } from "@prudent/ui/components/amount-field";
import { TextAreaField, TextField } from "@prudent/ui/components/text-field";
import { PriceOriginBadge } from "@prudent/ui/components/price-origin-badge";
import { formatDate, formatPercent } from "@prudent/ui/lib/format";
import { formatNaira } from "@prudent/ui/lib/money";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { nairaWords } from "@/features/forms/naira-words";
import { apiProblem } from "@/features/api-errors/api-problem";
import { ConfirmDialog } from "@/features/forms/confirm-dialog";
import { FormPanel, useFormState } from "@/features/forms/form-panel";
import {
  formatAge,
  formatRate,
  formatSourceAmount,
  outOfDateNotice,
  RateAttribution,
} from "@/features/prices/price-words";
import type { Portal } from "@/features/session/portals";
import type { TransactionDetail } from "@/features/transactions/transactions-queries";
import {
  useCloseInvestment,
  useRecordRepayment,
  useReverseRepayment,
} from "./repayments-queries";

type Investment = TransactionDetail["investments"][number];
type Repayment = Investment["repayments"][number];

/** Each investment with the repayments and reversals behind its figures. */
export function MoneyTab({
  detail,
  portal,
}: {
  detail: TransactionDetail;
  portal: Portal;
}) {
  return (
    <div className="flex flex-col gap-6">
      {portal === "investor" && (
        <p className="text-body text-muted-foreground">
          Only your own investment is shown. Other investors in this transaction
          are not.
        </p>
      )}
      <MarketCard detail={detail} />
      {detail.investments.map((investment) => (
        <InvestmentCard
          key={investment.id}
          investment={investment}
          portal={portal}
        />
      ))}
    </div>
  );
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

function InvestmentCard({
  investment,
  portal,
}: {
  investment: Investment;
  portal: Portal;
}) {
  const [recording, setRecording] = useState(false);
  const [reversing, setReversing] = useState<Repayment | null>(null);
  const canChange = portal === "prudent" && !investment.closed;
  const reversedReference = (id: string) =>
    investment.repayments.find((repayment) => repayment.id === id)?.reference;

  return (
    <Card>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-section-title">{investment.investor.name}</h2>
              {investment.closed && <Badge variant="outline">Closed</Badge>}
            </div>
            <p className="text-caption text-muted-foreground">
              Contract {formatDate(investment.contractStartsOn)} to{" "}
              {formatDate(investment.contractEndsOn)}
            </p>
          </div>
          {canChange && investment.outstandingPrincipalKobo > 0 && (
            <Button variant="secondary" onClick={() => setRecording(true)}>
              <Plus aria-hidden className="size-4" />
              Record repayment
            </Button>
          )}
        </div>
        <KeyValueList
          rows={[
            {
              label: "Principal",
              value: (
                <MoneyFigure kobo={investment.principalKobo} style="detail" />
              ),
            },
            {
              label: "Repaid",
              value: (
                <MoneyFigure kobo={investment.repaidKobo} style="detail" />
              ),
            },
            {
              label: "Outstanding",
              value: (
                <MoneyFigure
                  kobo={investment.outstandingPrincipalKobo}
                  style="detail"
                />
              ),
            },
            {
              label: "Principal due",
              value: formatDate(investment.principalDueOn),
            },
          ]}
        />
        {investment.repayments.length === 0 ? (
          <p className="text-body text-muted-foreground">
            No repayments recorded yet.
          </p>
        ) : (
          <DataTable
            caption={`Repayments from ${investment.investor.name}`}
            rows={investment.repayments}
            pageSize={10}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: "entry",
                header: "Entry",
                onPhone: "title",
                cell: (row) => (
                  <span className="flex flex-col">
                    <span>{row.reverses ? "Reversal" : "Repayment"}</span>
                    <span className="text-caption text-muted-foreground">
                      {row.reverses
                        ? `Undoes ${reversedReference(row.reverses.id) ?? "a repayment"}: ${row.reverses.reason}`
                        : row.reference}
                    </span>
                  </span>
                ),
              },
              {
                key: "received",
                header: "Date",
                onPhone: "detail",
                cell: (row) => formatDate(row.receivedOn),
              },
              {
                key: "state",
                header: "",
                onPhone: "detail",
                cell: (row) =>
                  row.reversedBy ? (
                    <Badge variant="outline">Reversed</Badge>
                  ) : canChange && !row.reverses ? (
                    <Button
                      variant="destructive"
                      onClick={() => setReversing(row)}
                    >
                      Reverse
                    </Button>
                  ) : null,
              },
              {
                key: "amount",
                header: "Amount",
                align: "end",
                onPhone: "figure",
                cell: (row) => (
                  <MoneyFigure
                    kobo={row.reverses ? -row.amountKobo : row.amountKobo}
                    style="detail"
                  />
                ),
              },
            ]}
          />
        )}
        {portal === "prudent" && !investment.closed && (
          <CloseInvestment investment={investment} />
        )}
      </div>
      {canChange && (
        <RecordRepaymentPanel
          investment={investment}
          open={recording}
          onOpenChange={setRecording}
        />
      )}
      {reversing && (
        <ReverseRepaymentPanel
          repayment={reversing}
          onClose={() => setReversing(null)}
        />
      )}
    </Card>
  );
}

function CloseInvestment({ investment }: { investment: Investment }) {
  const close = useCloseInvestment(investment.id);
  const [problem, setProblem] = useState<string | null>(null);
  const owed = investment.outstandingPrincipalKobo > 0;

  const [confirming, setConfirming] = useState(false);

  async function handleClose() {
    setProblem(null);
    try {
      await close.mutateAsync(undefined);
      setConfirming(false);
    } catch (error) {
      setProblem(apiProblem(error).message);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <p className="text-caption text-muted-foreground">
        {owed
          ? "The investment can be closed once nothing is outstanding."
          : "Nothing is outstanding. Closing records that this investment is finished; it cannot be reopened."}
      </p>
      <Button
        variant="secondary"
        className="w-fit"
        disabled={owed}
        onClick={() => {
          setProblem(null);
          setConfirming(true);
        }}
      >
        Close investment
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Close ${investment.investor.name}'s investment`}
        description="Nothing is outstanding. Closing records that this investment is finished, and it cannot be reopened."
        confirmLabel="Close investment"
        pendingLabel="Closing"
        pending={close.isPending}
        problem={problem}
        onConfirm={() => void handleClose()}
      />
    </div>
  );
}

function RecordRepaymentPanel({
  investment,
  open,
  onOpenChange,
}: {
  investment: Investment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const record = useRecordRepayment(investment.id);
  const today = lagosToday(new Date());
  const [amount, setAmount] = useState("");
  const [receivedOn, setReceivedOn] = useState(today);
  const [reference, setReference] = useState("");
  const [formRef, form] = useFormState();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const parsed = nairaToKobo(amount);
    if (!parsed.ok) found.amountKobo = parsed.problem;
    else if (parsed.value === 0)
      found.amountKobo = "Enter an amount above zero.";
    if (receivedOn === "") found.receivedOn = "Choose the date received.";
    if (reference.trim() === "")
      found.reference = "Enter the transfer reference.";
    if (!form.check(found) || !parsed.ok) return;
    await form.send(async () => {
      await record.mutateAsync({
        amountKobo: parsed.value,
        receivedOn,
        reference: reference.trim(),
      });
      setAmount("");
      setReference("");
      onOpenChange(false);
    });
  }

  return (
    <FormPanel
      id="repayment-form"
      title={`Record a repayment from ${investment.investor.name}`}
      description="Checked against what is still outstanding. A mistake is reversed later, never edited."
      submitLabel="Record repayment"
      pending={record.isPending}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={handleSubmit}
      form={form}
      formRef={formRef}
    >
      <AmountField
        label="Amount (₦)"
        unit="naira"
        value={amount}
        reading={nairaWords(amount)}
        error={form.errors.amountKobo}
        help={`What was received, up to the ${formatNaira(investment.outstandingPrincipalKobo, "detail")} outstanding.`}
        onValueChange={setAmount}
      />
      <DateField
        label="Date received"
        max={today}
        value={receivedOn}
        error={form.errors.receivedOn}
        onChange={(value) => setReceivedOn(value)}
      />
      <TextField
        label="Reference"
        maxLength={200}
        value={reference}
        error={form.errors.reference}
        help="The bank or transfer reference, so the money can be traced."
        onChange={(event) => setReference(event.target.value)}
      />
    </FormPanel>
  );
}

function ReverseRepaymentPanel({
  repayment,
  onClose,
}: {
  repayment: Repayment;
  onClose: () => void;
}) {
  const reverse = useReverseRepayment(repayment.id);
  const [reason, setReason] = useState("");
  const [formRef, form] = useFormState();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Record<string, string> =
      reason.trim() === "" ? { reason: "Say why it is being reversed." } : {};
    if (!form.check(found)) return;
    await form.send(async () => {
      await reverse.mutateAsync(reason.trim());
      onClose();
    });
  }

  return (
    <FormPanel
      id="reversal-form"
      title={`Reverse ${repayment.reference}`}
      description={`Adds a reversal of ${formatNaira(repayment.amountKobo, "detail")}, received ${formatDate(repayment.receivedOn)}. The original stays on record.`}
      submitLabel="Reverse repayment"
      pending={reverse.isPending}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onSubmit={handleSubmit}
      form={form}
      formRef={formRef}
    >
      <TextAreaField
        label="Reason"
        rows={4}
        maxLength={2000}
        value={reason}
        error={form.errors.reason}
        onChange={(event) => setReason(event.target.value)}
      />
    </FormPanel>
  );
}
