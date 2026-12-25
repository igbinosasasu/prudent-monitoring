"use client";

import {
  bpsToPercent,
  kgToTonnes,
  koboToNaira,
  nairaToKobo,
  percentToBps,
  planEstimate,
  tonnesToKg,
  type PlanWarning,
} from "@prudent/domain";
import { AmountField } from "@prudent/ui/components/amount-field";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Card } from "@prudent/ui/components/card";
import { ErrorState } from "@prudent/ui/components/error-state";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { SelectField } from "@prudent/ui/components/select";
import { TextAreaField, TextField } from "@prudent/ui/components/text-field";
import { formatAmountInput } from "@prudent/ui/lib/amount-input";
import { formatDate, formatPercent } from "@prudent/ui/lib/format";
import { formatNaira } from "@prudent/ui/lib/money";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { useCommodities } from "@/features/commodities/commodities-queries";
import { FormSection as Section } from "@/features/forms/form-section";
import { ConfirmDialog } from "@/features/forms/confirm-dialog";
import { nairaWords } from "@/features/forms/naira-words";
import { useFocusFirstError } from "@/features/forms/use-focus-first-error";
import {
  OrganisationField,
  type ChosenOrganisation,
} from "@/features/organisations/organisation-field";
import { usePrices } from "@/features/prices/prices-queries";
import { PastDeals } from "./past-deals";
import {
  useCreateTransaction,
  useUpdateTransaction,
  type CreateTransactionInput,
  type PastDeal,
  type TransactionDetail,
} from "./transactions-queries";

// Everything is held as typed text until submit, so a value the person typed
// survives a refusal exactly as they typed it.
type InvestorRow = {
  key: number;
  investor: ChosenOrganisation | null;
  principal: string;
  principalDueOn: string;
  contractStartsOn: string;
  contractEndsOn: string;
};

/** `id` is set on a milestone that already exists, so editing keeps it. */
type MilestoneRow = { key: number; id?: string; title: string; dueOn: string };

type Draft = {
  investee: ChosenOrganisation | null;
  commodityId: string;
  title: string;
  activity: string;
  location: string;
  plannedTonnes: string;
  startsOn: string;
  endsOn: string;
  procurementPrice: string;
  salePrice: string;
  thresholdPercent: string;
  investors: InvestorRow[];
  milestones: MilestoneRow[];
};

/** Field path, named as the API names it, to the message shown beside it. */
type Errors = Record<string, string>;

let nextRowKey = 1;
const newInvestor = (
  investor: ChosenOrganisation | null = null,
): InvestorRow => ({
  key: nextRowKey++,
  investor,
  principal: "",
  principalDueOn: "",
  contractStartsOn: "",
  contractEndsOn: "",
});
const newMilestone = (title = ""): MilestoneRow => ({
  key: nextRowKey++,
  title,
  dueOn: "",
});

const REQUIRED = "This is required.";

// Which error each typed value answers, so fixing a field clears its message.
const DRAFT_PATHS: Partial<Record<keyof Draft, string>> = {
  investee: "investeeId",
  commodityId: "commodityId",
  title: "title",
  activity: "activity",
  location: "location",
  plannedTonnes: "plannedVolumeKg",
  startsOn: "startsOn",
  endsOn: "endsOn",
  procurementPrice: "procurementPriceKoboPerTonne",
  salePrice: "projectedSalePriceKoboPerTonne",
  thresholdPercent: "shortfallThresholdBps",
};
const INVESTOR_PATHS: Record<keyof Omit<InvestorRow, "key">, string> = {
  investor: "investorId",
  principal: "principalKobo",
  principalDueOn: "principalDueOn",
  contractStartsOn: "contractStartsOn",
  contractEndsOn: "contractEndsOn",
};

function readDraft(draft: Draft): {
  input: CreateTransactionInput | null;
  errors: Errors;
} {
  const errors: Errors = {};
  const text = (path: string, value: string) => {
    if (value.trim() === "") errors[path] = REQUIRED;
    return value.trim();
  };
  const amount = (
    path: string,
    value: string,
    parse: typeof nairaToKobo,
  ): number => {
    const parsed = parse(value);
    if (!parsed.ok) {
      errors[path] = parsed.problem;
      return 0;
    }
    if (parsed.value === 0) errors[path] = "Enter an amount above zero.";
    return parsed.value;
  };
  const optionalAmount = (path: string, value: string) =>
    value.trim() === "" ? null : amount(path, value, nairaToKobo);

  const input: CreateTransactionInput = {
    investeeId: text("investeeId", draft.investee?.id ?? ""),
    commodityId: text("commodityId", draft.commodityId),
    title: text("title", draft.title),
    activity: text("activity", draft.activity),
    location: text("location", draft.location),
    plannedVolumeKg: amount("plannedVolumeKg", draft.plannedTonnes, tonnesToKg),
    startsOn: text("startsOn", draft.startsOn),
    endsOn: text("endsOn", draft.endsOn),
    procurementPriceKoboPerTonne: optionalAmount(
      "procurementPriceKoboPerTonne",
      draft.procurementPrice,
    ),
    projectedSalePriceKoboPerTonne: optionalAmount(
      "projectedSalePriceKoboPerTonne",
      draft.salePrice,
    ),
    shortfallThresholdBps: amount(
      "shortfallThresholdBps",
      draft.thresholdPercent,
      percentToBps,
    ),
    investments: draft.investors.map((row, index) => {
      const at = `investments.${index}`;
      return {
        investorId: text(`${at}.investorId`, row.investor?.id ?? ""),
        principalKobo: amount(
          `${at}.principalKobo`,
          row.principal,
          nairaToKobo,
        ),
        principalDueOn: text(`${at}.principalDueOn`, row.principalDueOn),
        contractStartsOn: text(`${at}.contractStartsOn`, row.contractStartsOn),
        contractEndsOn: text(`${at}.contractEndsOn`, row.contractEndsOn),
      };
    }),
    milestones: draft.milestones.map((row, index) => ({
      title: text(`milestones.${index}.title`, row.title),
      dueOn: text(`milestones.${index}.dueOn`, row.dueOn),
    })),
  };
  if (input.shortfallThresholdBps > 10_000) {
    errors.shortfallThresholdBps = "Enter 100 or less.";
  }
  return { input: Object.keys(errors).length === 0 ? input : null, errors };
}

const EMPTY_DRAFT = (): Draft => ({
  investee: null,
  commodityId: "",
  title: "",
  activity: "",
  location: "",
  plannedTonnes: "",
  startsOn: "",
  endsOn: "",
  procurementPrice: "",
  salePrice: "",
  thresholdPercent: "10",
  investors: [newInvestor()],
  milestones: [newMilestone()],
});

/** Stored digits as an amount field shows them: 1400000.5 as 1,400,000.5. */
function grouped(text: string): string {
  return formatAmountInput(text, 0, 3).text;
}

/** The stored terms as the text a person would have typed. */
function draftFrom(existing: TransactionDetail): Draft {
  return {
    investee: existing.investee,
    commodityId: existing.commodity.id,
    title: existing.title,
    activity: existing.activity,
    location: existing.location,
    plannedTonnes: grouped(kgToTonnes(existing.plannedVolumeKg)),
    startsOn: existing.startsOn,
    endsOn: existing.endsOn,
    procurementPrice:
      existing.procurementPriceKoboPerTonne === null
        ? ""
        : grouped(koboToNaira(existing.procurementPriceKoboPerTonne)),
    salePrice:
      existing.projectedSalePriceKoboPerTonne === null
        ? ""
        : grouped(koboToNaira(existing.projectedSalePriceKoboPerTonne)),
    thresholdPercent: bpsToPercent(existing.shortfallThresholdBps),
    investors: existing.investments.map((investment) => ({
      key: nextRowKey++,
      investor: investment.investor,
      principal: grouped(koboToNaira(investment.principalKobo)),
      principalDueOn: investment.principalDueOn,
      contractStartsOn: investment.contractStartsOn,
      contractEndsOn: investment.contractEndsOn,
    })),
    milestones: existing.milestones.map((milestone) => ({
      key: nextRowKey++,
      id: milestone.id,
      title: milestone.title,
      dueOn: milestone.dueOn,
    })),
  };
}

// Kept apart from readDraft's return so the milestone ids, which only an edit
// sends, never reach the create route.
function milestoneChanges(draft: Draft) {
  return draft.milestones.map((row) => ({
    ...(row.id ? { id: row.id } : {}),
    title: row.title.trim(),
    dueOn: row.dueOn.trim(),
  }));
}

const WARNINGS: Record<PlanWarning, (market: string) => string> = {
  purchase_cost_above_funding: () =>
    "Buying the planned volume costs more than the funding.",
  purchase_cost_below_half_funding: () =>
    "Buying the planned volume uses less than half the funding.",
  sale_price_below_purchase_price: () =>
    "The selling price is below the buying price.",
  purchase_price_far_from_market: (market) =>
    `The buying price is more than 50% away from today's market price of ${market} a tonne.`,
  sale_price_far_from_market: (market) =>
    `The selling price is more than 50% away from today's market price of ${market} a tonne.`,
};

/** A typed amount as a number when it reads cleanly, for the live estimate. */
function quietly(text: string, parse: typeof nairaToKobo): number | null {
  const parsed = parse(text);
  return parsed.ok && parsed.value > 0 ? parsed.value : null;
}

/** True when the person has typed anything a past deal would replace. */
function typedWhatADealReplaces(draft: Draft): boolean {
  return (
    draft.investors.some((row) => row.investor !== null) ||
    draft.commodityId !== "" ||
    draft.location.trim() !== "" ||
    draft.activity.trim() !== "" ||
    draft.thresholdPercent !== EMPTY_DRAFT().thresholdPercent ||
    draft.milestones.some((row) => row.title.trim() !== "")
  );
}

/** Creates a transaction, or with `existing` changes its terms. */
export function TransactionForm({
  existing,
}: {
  existing?: TransactionDetail;
}) {
  const router = useRouter();
  const commodities = useCommodities();
  const prices = usePrices();
  const create = useCreateTransaction();
  const change = useUpdateTransaction(existing?.id ?? "");
  const [draft, setDraft] = useState<Draft>(() =>
    existing ? draftFrom(existing) : EMPTY_DRAFT(),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [replacing, setReplacing] = useState<PastDeal | null>(null);
  const form = useFocusFirstError<HTMLFormElement>(
    Object.keys(errors).length,
    attempt,
  );

  if (commodities.isPending) return <TransactionFormSkeleton />;
  if (commodities.isError) {
    return (
      <Card>
        <ErrorState
          title="The form could not be prepared"
          description="The commodities could not be loaded. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => commodities.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const market =
    prices.data?.find((entry) => entry.commodity.id === draft.commodityId)
      ?.price ?? null;
  const estimate = planEstimate({
    principalsKobo: draft.investors.flatMap((row) => {
      const kobo = quietly(row.principal, nairaToKobo);
      return kobo === null ? [] : [kobo];
    }),
    plannedVolumeKg: quietly(draft.plannedTonnes, tonnesToKg),
    procurementKoboPerTonne: quietly(draft.procurementPrice, nairaToKobo),
    projectedSaleKoboPerTonne: quietly(draft.salePrice, nairaToKobo),
    marketKoboPerTonne: market?.koboPerTonne ?? null,
  });
  const marketText = market ? formatNaira(market.koboPerTonne, "detail") : "";

  function clearErrors(paths: readonly string[]) {
    if (!paths.some((path) => path in errors)) return;
    const remaining = { ...errors };
    for (const path of paths) delete remaining[path];
    setErrors(remaining);
    if (Object.keys(remaining).length === 0) setMessage(null);
  }
  function update(changes: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...changes }));
    clearErrors(
      Object.entries(DRAFT_PATHS).flatMap(([key, path]) =>
        key in changes && path ? [path] : [],
      ),
    );
  }
  function updateInvestor(
    key: number,
    changes: Partial<Omit<InvestorRow, "key">>,
  ) {
    const index = draft.investors.findIndex((row) => row.key === key);
    setDraft((current) => ({
      ...current,
      investors: current.investors.map((row) =>
        row.key === key ? { ...row, ...changes } : row,
      ),
    }));
    clearErrors(
      Object.entries(INVESTOR_PATHS).flatMap(([field, path]) =>
        field in changes ? [`investments.${index}.${path}`] : [],
      ),
    );
  }
  function updateMilestone(
    key: number,
    changes: Partial<Omit<MilestoneRow, "key">>,
  ) {
    const index = draft.milestones.findIndex((row) => row.key === key);
    setDraft((current) => ({
      ...current,
      milestones: current.milestones.map((row) =>
        row.key === key ? { ...row, ...changes } : row,
      ),
    }));
    clearErrors(
      Object.keys(changes).map((field) => `milestones.${index}.${field}`),
    );
  }
  // Errors name rows by position, so they would point at the wrong row after
  // one is removed. They come back on the next submit.
  function removeRow(changes: Partial<Draft>) {
    update(changes);
    setErrors({});
  }

  /** Copies what a past deal shares with the new one, never its money or dates. */
  function applyDeal(deal: PastDeal) {
    const { copy } = deal;
    setDraft((current) => ({
      ...current,
      commodityId: copy.commodityId,
      location: copy.location,
      activity: copy.activity,
      thresholdPercent: bpsToPercent(copy.shortfallThresholdBps),
      investors: deal.investors.map((investor) => newInvestor(investor)),
      milestones:
        copy.milestoneTitles.length > 0
          ? copy.milestoneTitles.map((title) => newMilestone(title))
          : [newMilestone()],
    }));
    setErrors({});
    setMessage(null);
    setReplacing(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempt((count) => count + 1);
    setMessage(null);
    const { input, errors: found } = readDraft(draft);
    setErrors(found);
    if (!input) {
      setMessage("Some details need correcting.");
      return;
    }
    try {
      if (existing) {
        // The investee is fixed, so the edit route does not take it.
        await change.mutateAsync({
          commodityId: input.commodityId,
          title: input.title,
          activity: input.activity,
          location: input.location,
          plannedVolumeKg: input.plannedVolumeKg,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          procurementPriceKoboPerTonne: input.procurementPriceKoboPerTonne,
          projectedSalePriceKoboPerTonne: input.projectedSalePriceKoboPerTonne,
          shortfallThresholdBps: input.shortfallThresholdBps,
          investments: input.investments,
          milestones: milestoneChanges(draft),
        });
        router.push(`/prudent/transactions/${existing.id}`);
      } else {
        const created = await create.mutateAsync(input);
        router.push(`/prudent/transactions/${created.id}`);
      }
    } catch (error) {
      const problem = apiProblem(error);
      setErrors(problem.fields);
      setMessage(problem.message);
    }
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-6"
    >
      {message && (
        <p role="alert" className="text-body text-destructive">
          {message}
        </p>
      )}

      <Section title="Investee" description="The business being financed.">
        <OrganisationField
          kind="investee"
          label="Investee"
          help={
            existing
              ? "Fixed once the transaction exists."
              : "Type part of its name, for example Alpha. The sector and location tell similar names apart."
          }
          disabled={existing !== undefined}
          value={draft.investee}
          error={errors.investeeId}
          onChange={(value) => update({ investee: value })}
        />
        {!existing && draft.investee && (
          <PastDeals
            key={draft.investee.id}
            investeeId={draft.investee.id}
            onUse={(deal) =>
              typedWhatADealReplaces(draft)
                ? setReplacing(deal)
                : applyDeal(deal)
            }
          />
        )}
      </Section>

      <Section
        title="Activity"
        description="What the money is for, where, and over what period."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Title"
            help="A short name people will recognise, for example Alpha sesame, harvest season."
            value={draft.title}
            error={errors.title}
            onChange={(event) => update({ title: event.target.value })}
          />
          <SelectField
            label="Commodity"
            help="What the investee buys and sells."
            placeholder="Choose a commodity"
            options={commodities.data.map((commodity) => ({
              value: commodity.id,
              label: commodity.name,
            }))}
            value={draft.commodityId}
            error={errors.commodityId}
            onValueChange={(value) => update({ commodityId: value })}
          />
        </div>
        <TextAreaField
          label="Commercial activity"
          help="How the investee will buy, store and sell, for example: Buy sesame from Kano farmers, clean it and sell to exporters."
          value={draft.activity}
          error={errors.activity}
          onChange={(event) => update({ activity: event.target.value })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Location"
            help="Where the stock is bought or kept, for example Kano."
            value={draft.location}
            error={errors.location}
            onChange={(event) => update({ location: event.target.value })}
          />
          <AmountField
            label="Planned volume (t)"
            unit="tonnes"
            help="How much the investee plans to buy, for example 100 or 0.5."
            value={draft.plannedTonnes}
            error={errors.plannedVolumeKg}
            onValueChange={(text) => update({ plannedTonnes: text })}
          />
          <DateField
            label="Starts"
            help="When buying begins."
            value={draft.startsOn}
            error={errors.startsOn}
            onChange={(value) => update({ startsOn: value })}
          />
          <DateField
            label="Ends"
            help="When the last stock should be sold."
            value={draft.endsOn}
            error={errors.endsOn}
            onChange={(value) => update({ endsOn: value })}
          />
        </div>
      </Section>

      <Section
        title="Investors"
        description="One card for each investor: what it puts in, when it is due back, and its contract dates."
      >
        <Rows
          label="Investors"
          error={errors.investments}
          addLabel="Add investor"
          onAdd={() =>
            update({ investors: [...draft.investors, newInvestor()] })
          }
        >
          {draft.investors.map((row, index) => (
            <Row
              key={row.key}
              title={row.investor?.name ?? `Investor ${index + 1}`}
              removeLabel={`Remove ${row.investor?.name ?? `investor ${index + 1}`}`}
              canRemove={draft.investors.length > 1}
              onRemove={() =>
                removeRow({
                  investors: draft.investors.filter(
                    (candidate) => candidate.key !== row.key,
                  ),
                })
              }
            >
              <OrganisationField
                kind="investor"
                label="Investor"
                help="Type part of its name, for example Capital."
                value={row.investor}
                error={errors[`investments.${index}.investorId`]}
                onChange={(value) =>
                  updateInvestor(row.key, { investor: value })
                }
                unavailable={(organisation) =>
                  draft.investors.some(
                    (other) =>
                      other.key !== row.key &&
                      other.investor?.id === organisation.id,
                  )
                    ? "Already chosen in another card"
                    : null
                }
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <AmountField
                  label="Principal (₦)"
                  unit="naira"
                  help="What this investor puts in, for example 100,000,000."
                  value={row.principal}
                  reading={nairaWords(row.principal)}
                  error={errors[`investments.${index}.principalKobo`]}
                  onValueChange={(text) =>
                    updateInvestor(row.key, { principal: text })
                  }
                />
                <DateField
                  label="Principal due"
                  help="When the principal must be repaid."
                  value={row.principalDueOn}
                  error={errors[`investments.${index}.principalDueOn`]}
                  onChange={(value) =>
                    updateInvestor(row.key, { principalDueOn: value })
                  }
                />
                <DateField
                  label="Contract starts"
                  help="The first day of this investor's contract."
                  value={row.contractStartsOn}
                  error={errors[`investments.${index}.contractStartsOn`]}
                  onChange={(value) =>
                    updateInvestor(row.key, { contractStartsOn: value })
                  }
                />
                <DateField
                  label="Contract ends"
                  help="The last day of this investor's contract."
                  value={row.contractEndsOn}
                  error={errors[`investments.${index}.contractEndsOn`]}
                  onChange={(value) =>
                    updateInvestor(row.key, { contractEndsOn: value })
                  }
                />
              </div>
            </Row>
          ))}
        </Rows>
      </Section>

      <Section
        title="Prices and alert"
        description="The prices the plan assumes, per tonne, and when to warn about slow buying."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <AmountField
            label="Buying price per tonne (₦)"
            unit="naira"
            help="What the investee pays, for example 1,200,000. Leave empty if not agreed yet."
            value={draft.procurementPrice}
            reading={nairaWords(draft.procurementPrice)}
            error={errors.procurementPriceKoboPerTonne}
            onValueChange={(text) => update({ procurementPrice: text })}
          />
          <AmountField
            label="Selling price per tonne (₦)"
            unit="naira"
            help="What the investee expects to sell at, for example 1,500,000. Leave empty if not agreed yet."
            value={draft.salePrice}
            reading={nairaWords(draft.salePrice)}
            error={errors.projectedSalePriceKoboPerTonne}
            onValueChange={(text) => update({ salePrice: text })}
          />
          <AmountField
            label="Shortfall alert (%)"
            unit="percent"
            help="Alert when buying falls this far behind plan, for example 10."
            value={draft.thresholdPercent}
            error={errors.shortfallThresholdBps}
            onValueChange={(text) => update({ thresholdPercent: text })}
          />
        </div>
        {draft.commodityId !== "" && (
          <p className="text-caption text-muted-foreground">
            {market
              ? `Today's market price: ${marketText} a tonne, from ${market.sourceName}, ${formatDate(market.observedOn)}.`
              : "There is no market price for this commodity yet."}
          </p>
        )}
      </Section>

      <Section
        title="Plan estimate"
        description="Worked out as you type. An estimate before transport, storage and other costs."
      >
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <Figure label="Total funding" kobo={estimate.fundingKobo} />
          <Figure
            label="Cost to buy the planned volume"
            kobo={estimate.purchaseCostKobo}
          />
          <Figure label="Expected sales" kobo={estimate.expectedSalesKobo} />
          <div className="flex flex-col gap-1">
            <dt className="text-caption text-muted-foreground">
              Expected margin
            </dt>
            <dd className="text-body tabular-nums">
              {estimate.marginKobo === null || estimate.marginBps === null
                ? "Needs the volume and both prices"
                : `${formatNaira(estimate.marginKobo, "detail")}, ${formatPercent(estimate.marginBps)} of the cost`}
            </dd>
          </div>
        </dl>
        {estimate.warnings.length > 0 && (
          <ul role="status" className="flex flex-col gap-2">
            {estimate.warnings.map((warning) => (
              <li
                key={warning}
                className="flex items-start gap-2 rounded-inner bg-warning-muted px-3 py-2 text-body text-warning"
              >
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {WARNINGS[warning](marketText)}
              </li>
            ))}
            <li className="text-caption text-muted-foreground">
              These are only warnings: the transaction can still be saved.
            </li>
          </ul>
        )}
      </Section>

      <Section
        title="Milestones"
        description="The obligations the investee must meet, in order, with their due dates."
      >
        <Rows
          label="Milestones"
          error={errors.milestones}
          addLabel="Add milestone"
          onAdd={() =>
            update({ milestones: [...draft.milestones, newMilestone()] })
          }
        >
          {draft.milestones.map((row, index) => (
            <Row
              key={row.key}
              removeLabel={`Remove milestone ${index + 1}`}
              canRemove={draft.milestones.length > 1}
              onRemove={() =>
                removeRow({
                  milestones: draft.milestones.filter(
                    (candidate) => candidate.key !== row.key,
                  ),
                })
              }
            >
              <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
                <TextField
                  label={`Milestone ${index + 1}`}
                  help="Something that can be checked, for example 50 tonnes in store."
                  value={row.title}
                  error={errors[`milestones.${index}.title`]}
                  onChange={(event) =>
                    updateMilestone(row.key, { title: event.target.value })
                  }
                />
                <DateField
                  label="Due"
                  help="The day it must be met."
                  value={row.dueOn}
                  error={errors[`milestones.${index}.dueOn`]}
                  onChange={(value) =>
                    updateMilestone(row.key, { dueOn: value })
                  }
                />
              </div>
            </Row>
          ))}
        </Rows>
      </Section>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            router.push(
              existing
                ? `/prudent/transactions/${existing.id}`
                : "/prudent/transactions",
            )
          }
        >
          Cancel
        </Button>
        {existing ? (
          <Button type="submit" disabled={change.isPending}>
            {change.isPending ? "Saving" : "Save changes"}
          </Button>
        ) : (
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating" : "Create transaction"}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={replacing !== null}
        onOpenChange={(open) => !open && setReplacing(null)}
        title="Replace what you typed?"
        description={`Using "${replacing?.title ?? ""}" replaces the investors, commodity, location, activity, shortfall alert and milestones you have entered. The title, amounts, prices and dates stay as they are.`}
        confirmLabel="Use this deal"
        pendingLabel="Using"
        pending={false}
        problem={null}
        onConfirm={() => replacing && applyDeal(replacing)}
      />
    </form>
  );
}

function Figure({ label, kobo }: { label: string; kobo: number | null }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-body tabular-nums">
        {kobo === null
          ? "Needs the volume and a price"
          : formatNaira(kobo, "detail")}
      </dd>
    </div>
  );
}

/** The four form sections, each a card of labelled fields. */
export function TransactionFormSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      {[2, 4, 3, 1].map((fields, section) => (
        <div
          key={section}
          className="flex flex-col gap-5 rounded-card bg-card p-5 shadow-card sm:p-6"
        >
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-32 rounded-inner" />
            <Skeleton className="h-4 w-2/3 rounded-inner" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: fields }, (_, field) => (
              <div key={field} className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-24 rounded-inner" />
                <Skeleton className="h-10 w-full rounded-field" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Rows({
  label,
  error,
  addLabel,
  onAdd,
  children,
}: {
  label: string;
  error: string | undefined;
  addLabel: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      {children}
      {error && <p className="text-caption text-destructive">{error}</p>}
      <Button
        type="button"
        variant="secondary"
        className="w-fit"
        onClick={onAdd}
      >
        <Plus aria-hidden className="size-4" />
        {addLabel}
      </Button>
    </div>
  );
}

function Row({
  title,
  removeLabel,
  canRemove,
  onRemove,
  children,
}: {
  /** Names the card, such as the investor it holds. */
  title?: string;
  removeLabel: string;
  canRemove: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 rounded-inner bg-background p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {title && <h3 className="text-label">{title}</h3>}
        {children}
      </div>
      {canRemove && (
        <Button
          type="button"
          variant="quiet"
          aria-label={removeLabel}
          className="size-10 shrink-0 px-0"
          onClick={onRemove}
        >
          <Trash2 aria-hidden className="size-4" />
        </Button>
      )}
    </div>
  );
}
