"use client";

import {
  bpsToPercent,
  kgToTonnes,
  koboToNaira,
  nairaToKobo,
  percentToBps,
  tonnesToKg,
} from "@prudent/domain";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Card } from "@prudent/ui/components/card";
import { ErrorState } from "@prudent/ui/components/error-state";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { SelectField } from "@prudent/ui/components/select";
import { TextAreaField, TextField } from "@prudent/ui/components/text-field";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { useCommodities } from "@/features/commodities/commodities-queries";
import { FormSection as Section } from "@/features/forms/form-section";
import { useFocusFirstError } from "@/features/forms/use-focus-first-error";
import { useOrganisations } from "@/features/organisations/organisations-queries";
import {
  useCreateTransaction,
  useUpdateTransaction,
  type CreateTransactionInput,
  type TransactionDetail,
} from "./transactions-queries";

// Everything is held as typed text until submit, so a value the person typed
// survives a refusal exactly as they typed it.
type InvestorRow = {
  key: number;
  investorId: string;
  principal: string;
  principalDueOn: string;
  contractStartsOn: string;
  contractEndsOn: string;
};

/** `id` is set on a milestone that already exists, so editing keeps it. */
type MilestoneRow = { key: number; id?: string; title: string; dueOn: string };

type Draft = {
  investeeId: string;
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
const newInvestor = (): InvestorRow => ({
  key: nextRowKey++,
  investorId: "",
  principal: "",
  principalDueOn: "",
  contractStartsOn: "",
  contractEndsOn: "",
});
const newMilestone = (): MilestoneRow => ({
  key: nextRowKey++,
  title: "",
  dueOn: "",
});

const REQUIRED = "This is required.";

// Which error each typed value answers, so fixing a field clears its message.
const DRAFT_PATHS: Partial<Record<keyof Draft, string>> = {
  investeeId: "investeeId",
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
  investorId: "investorId",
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
    investeeId: text("investeeId", draft.investeeId),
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
        investorId: text(`${at}.investorId`, row.investorId),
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
  investeeId: "",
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

/** The stored terms as the text a person would have typed. */
function draftFrom(existing: TransactionDetail): Draft {
  return {
    investeeId: existing.investee.id,
    commodityId: existing.commodity.id,
    title: existing.title,
    activity: existing.activity,
    location: existing.location,
    plannedTonnes: kgToTonnes(existing.plannedVolumeKg),
    startsOn: existing.startsOn,
    endsOn: existing.endsOn,
    procurementPrice:
      existing.procurementPriceKoboPerTonne === null
        ? ""
        : koboToNaira(existing.procurementPriceKoboPerTonne),
    salePrice:
      existing.projectedSalePriceKoboPerTonne === null
        ? ""
        : koboToNaira(existing.projectedSalePriceKoboPerTonne),
    thresholdPercent: bpsToPercent(existing.shortfallThresholdBps),
    investors: existing.investments.map((investment) => ({
      key: nextRowKey++,
      investorId: investment.investor.id,
      principal: koboToNaira(investment.principalKobo),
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

/** Creates a transaction, or with `existing` changes its terms. */
export function TransactionForm({
  existing,
}: {
  existing?: TransactionDetail;
}) {
  const router = useRouter();
  const investees = useOrganisations("investee");
  const investors = useOrganisations("investor");
  const commodities = useCommodities();
  const create = useCreateTransaction();
  const change = useUpdateTransaction(existing?.id ?? "");
  const [draft, setDraft] = useState<Draft>(() =>
    existing ? draftFrom(existing) : EMPTY_DRAFT(),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const form = useFocusFirstError<HTMLFormElement>(
    Object.keys(errors).length,
    attempt,
  );

  if (investees.isPending || investors.isPending || commodities.isPending) {
    return <TransactionFormSkeleton />;
  }
  if (investees.isError || investors.isError || commodities.isError) {
    return (
      <Card>
        <ErrorState
          title="The form could not be prepared"
          description="Investees, investors or commodities could not be loaded. Check your connection, then try again."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                void investees.refetch();
                void investors.refetch();
                void commodities.refetch();
              }}
            >
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const investorOptions = investors.data.map((organisation) => ({
    value: organisation.id,
    label: organisation.name,
  }));
  const investorName = (id: string) =>
    investors.data.find((organisation) => organisation.id === id)?.name;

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

      <Section
        title="Parties"
        description="The business being financed and the investors financing it."
      >
        <SelectField
          label="Investee"
          help={existing ? "Fixed once the transaction exists." : undefined}
          disabled={existing !== undefined}
          placeholder="Choose an investee"
          options={investees.data.map((organisation) => ({
            value: organisation.id,
            label: organisation.name,
          }))}
          value={draft.investeeId}
          error={errors.investeeId}
          onValueChange={(value) => update({ investeeId: value })}
        />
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
              removeLabel={`Remove investor ${index + 1}`}
              canRemove={draft.investors.length > 1}
              onRemove={() =>
                removeRow({
                  investors: draft.investors.filter(
                    (candidate) => candidate.key !== row.key,
                  ),
                })
              }
            >
              <SelectField
                label={`Investor ${index + 1}`}
                placeholder="Choose an investor"
                options={investorOptions}
                value={row.investorId}
                error={errors[`investments.${index}.investorId`]}
                onValueChange={(value) =>
                  updateInvestor(row.key, { investorId: value })
                }
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <DateField
                  label="Contract starts"
                  value={row.contractStartsOn}
                  error={errors[`investments.${index}.contractStartsOn`]}
                  onChange={(value) =>
                    updateInvestor(row.key, {
                      contractStartsOn: value,
                    })
                  }
                />
                <DateField
                  label="Contract ends"
                  value={row.contractEndsOn}
                  error={errors[`investments.${index}.contractEndsOn`]}
                  onChange={(value) =>
                    updateInvestor(row.key, {
                      contractEndsOn: value,
                    })
                  }
                />
              </div>
            </Row>
          ))}
        </Rows>
      </Section>

      <Section
        title="Activity"
        description="What the money is for, where, and over what period."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Title"
            value={draft.title}
            error={errors.title}
            onChange={(event) => update({ title: event.target.value })}
          />
          <SelectField
            label="Commodity"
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
          help="How the investee will procure, store and sell the commodity."
          value={draft.activity}
          error={errors.activity}
          onChange={(event) => update({ activity: event.target.value })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Location"
            value={draft.location}
            error={errors.location}
            onChange={(event) => update({ location: event.target.value })}
          />
          <TextField
            label="Planned volume, tonnes"
            inputMode="decimal"
            help="Up to three decimal places, for example 500 or 0.5."
            value={draft.plannedTonnes}
            error={errors.plannedVolumeKg}
            onChange={(event) => update({ plannedTonnes: event.target.value })}
          />
          <DateField
            label="Starts"
            value={draft.startsOn}
            error={errors.startsOn}
            onChange={(value) => update({ startsOn: value })}
          />
          <DateField
            label="Ends"
            value={draft.endsOn}
            error={errors.endsOn}
            onChange={(value) => update({ endsOn: value })}
          />
        </div>
      </Section>

      <Section
        title="Money"
        description="What each investor puts in and when it is due back, and the prices the plan assumes."
      >
        {draft.investors.map((row, index) => (
          <div key={row.key} className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Principal from ${investorName(row.investorId) ?? `investor ${index + 1}`}, naira`}
              inputMode="decimal"
              value={row.principal}
              error={errors[`investments.${index}.principalKobo`]}
              onChange={(event) =>
                updateInvestor(row.key, { principal: event.target.value })
              }
            />
            <DateField
              label="Principal due"
              value={row.principalDueOn}
              error={errors[`investments.${index}.principalDueOn`]}
              onChange={(value) =>
                updateInvestor(row.key, { principalDueOn: value })
              }
            />
          </div>
        ))}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Procurement price per tonne, naira"
            inputMode="decimal"
            help="Leave empty if not agreed yet."
            value={draft.procurementPrice}
            error={errors.procurementPriceKoboPerTonne}
            onChange={(event) =>
              update({ procurementPrice: event.target.value })
            }
          />
          <TextField
            label="Projected sale price per tonne, naira"
            inputMode="decimal"
            help="Leave empty if not agreed yet."
            value={draft.salePrice}
            error={errors.projectedSalePriceKoboPerTonne}
            onChange={(event) => update({ salePrice: event.target.value })}
          />
          <TextField
            label="Procurement shortfall alert, percent"
            inputMode="decimal"
            help="Alert when procurement falls this far behind plan."
            value={draft.thresholdPercent}
            error={errors.shortfallThresholdBps}
            onChange={(event) =>
              update({ thresholdPercent: event.target.value })
            }
          />
        </div>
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
                  value={row.title}
                  error={errors[`milestones.${index}.title`]}
                  onChange={(event) =>
                    updateMilestone(row.key, { title: event.target.value })
                  }
                />
                <DateField
                  label="Due"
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
    </form>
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
  removeLabel,
  canRemove,
  onRemove,
  children,
}: {
  removeLabel: string;
  canRemove: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 rounded-inner bg-background p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-4">{children}</div>
      {canRemove && (
        <Button
          type="button"
          variant="quiet"
          aria-label={removeLabel}
          className="mt-6 size-10 shrink-0 px-0"
          onClick={onRemove}
        >
          <Trash2 aria-hidden className="size-4" />
        </Button>
      )}
    </div>
  );
}
