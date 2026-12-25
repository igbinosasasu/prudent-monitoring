"use client";

import { tonnesToKg } from "@prudent/domain";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Card } from "@prudent/ui/components/card";
import { ErrorState } from "@prudent/ui/components/error-state";
import { DetailsSkeleton } from "@prudent/ui/components/skeleton";
import { TextAreaField, TextField } from "@prudent/ui/components/text-field";
import { formatDate, formatTonnes } from "@prudent/ui/lib/format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { FormSection } from "@/features/forms/form-section";
import { useFocusFirstError } from "@/features/forms/use-focus-first-error";
import { useTransaction } from "@/features/transactions/transactions-queries";
import {
  useCreateReport,
  useReport,
  useUpdateDraft,
  type CreateReportInput,
  type ReportDetail,
} from "./reports-queries";

// Typed text until submit, so a refused value comes back exactly as typed.
type Draft = {
  title: string;
  visitedOn: string;
  findings: string;
  procuredTonnes: string;
  soldTonnes: string;
  /** Milestone id to its completion date; present means ticked. */
  completed: Record<string, string>;
};

type Errors = Record<string, string>;

const REQUIRED = "This is required.";

function tonnesText(kg: number): string {
  return formatTonnes(kg).replace(/ t$/, "").replaceAll(",", "");
}

function readDraft(
  draft: Draft,
  milestoneOrder: readonly string[],
): { input: CreateReportInput | null; errors: Errors } {
  const errors: Errors = {};
  const text = (path: string, value: string) => {
    if (value.trim() === "") errors[path] = REQUIRED;
    return value.trim();
  };
  const tonnes = (path: string, value: string) => {
    const parsed = tonnesToKg(value);
    if (!parsed.ok) {
      errors[path] = parsed.problem;
      return 0;
    }
    return parsed.value;
  };
  const ticked = milestoneOrder.filter((id) => id in draft.completed);
  const input: CreateReportInput = {
    title: text("title", draft.title),
    visitedOn: text("visitedOn", draft.visitedOn),
    findings: text("findings", draft.findings),
    procuredVolumeKg: tonnes("procuredVolumeKg", draft.procuredTonnes),
    soldVolumeKg: tonnes("soldVolumeKg", draft.soldTonnes),
    milestones: ticked.map((milestoneId, index) => ({
      milestoneId,
      completedOn: text(
        `milestones.${index}.completedOn`,
        draft.completed[milestoneId] ?? "",
      ),
    })),
  };
  return { input: Object.keys(errors).length === 0 ? input : null, errors };
}

/** Writes a new report, or changes the draft of an existing one. */
export function ReportForm({
  transactionId,
  report,
}: {
  transactionId: string;
  report?: ReportDetail;
}) {
  const router = useRouter();
  const transaction = useTransaction(transactionId);
  const draftVersion = report?.versions[0];
  const create = useCreateReport(transactionId);
  const update = useUpdateDraft(report?.id ?? "");
  const headingFixed = draftVersion !== undefined && draftVersion.version > 1;
  const [draft, setDraft] = useState<Draft>(() => ({
    title: report?.title ?? "",
    visitedOn: report?.visitedOn ?? "",
    findings: draftVersion?.findings ?? "",
    procuredTonnes: draftVersion
      ? tonnesText(draftVersion.procuredVolumeKg)
      : "",
    soldTonnes: draftVersion ? tonnesText(draftVersion.soldVolumeKg) : "0",
    completed: Object.fromEntries(
      (draftVersion?.milestones ?? []).map((completion) => [
        completion.milestoneId,
        completion.completedOn,
      ]),
    ),
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const form = useFocusFirstError<HTMLFormElement>(
    Object.keys(errors).length,
    attempt,
  );

  if (transaction.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <DetailsSkeleton rows={2} />
        <DetailsSkeleton rows={4} />
        <DetailsSkeleton rows={3} />
      </div>
    );
  }
  if (transaction.isError) {
    return (
      <Card>
        <ErrorState
          title="The form could not be prepared"
          description="The transaction could not be loaded. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => transaction.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const milestones = transaction.data.milestones;
  const milestoneOrder = milestones.map((milestone) => milestone.id);
  const tickedOrder = milestoneOrder.filter((id) => id in draft.completed);
  const back = report
    ? `/prudent/transactions/${transactionId}/reports/${report.id}`
    : `/prudent/transactions/${transactionId}?tab=monitoring`;

  function change(changes: Partial<Draft>, paths: readonly string[]) {
    setDraft((current) => ({ ...current, ...changes }));
    if (!paths.some((path) => path in errors)) return;
    const remaining = { ...errors };
    for (const path of paths) delete remaining[path];
    setErrors(remaining);
    if (Object.keys(remaining).length === 0) setMessage(null);
  }

  function setCompletion(milestoneId: string, date: string | null) {
    const completed = { ...draft.completed };
    if (date === null) delete completed[milestoneId];
    else completed[milestoneId] = date;
    // Completion errors are named by position among the ticked milestones,
    // which ticking changes, so they are cleared and come back on submit.
    const stale = Object.keys(errors).filter((path) =>
      path.startsWith("milestones."),
    );
    change({ completed }, stale);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempt((count) => count + 1);
    setMessage(null);
    const { input, errors: found } = readDraft(draft, milestoneOrder);
    setErrors(found);
    if (!input) {
      setMessage("Some details need correcting.");
      return;
    }
    try {
      if (report) {
        const { title, visitedOn, ...content } = input;
        await update.mutateAsync(
          headingFixed ? content : { title, visitedOn, ...content },
        );
        router.push(back);
      } else {
        const created = await create.mutateAsync(input);
        router.push(
          `/prudent/transactions/${transactionId}/reports/${created.id}`,
        );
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
      className="flex max-w-[720px] flex-col gap-6"
    >
      {message && (
        <p role="alert" className="text-body text-destructive">
          {message}
        </p>
      )}
      <FormSection
        title="Visit"
        description={
          headingFixed
            ? "The title and visit date were fixed when the report was first submitted."
            : "Which visit this report records. The visit date decides which report is current."
        }
      >
        <TextField
          label="Title"
          value={draft.title}
          disabled={headingFixed}
          error={errors.title}
          maxLength={200}
          onChange={(event) => change({ title: event.target.value }, ["title"])}
        />
        <DateField
          label="Visit date"
          value={draft.visitedOn}
          disabled={headingFixed}
          error={errors.visitedOn}
          help="Not in the future."
          onChange={(value) => change({ visitedOn: value }, ["visitedOn"])}
        />
        <TextAreaField
          label="Findings"
          rows={6}
          value={draft.findings}
          error={errors.findings}
          help="What was seen: stock, storage, sales and anything that needs attention."
          maxLength={10000}
          onChange={(event) =>
            change({ findings: event.target.value }, ["findings"])
          }
        />
      </FormSection>

      <FormSection
        title="Volumes"
        description={`Totals to date, against ${formatTonnes(transaction.data.plannedVolumeKg)} planned.`}
      >
        <TextField
          label="Procured to date, tonnes"
          inputMode="decimal"
          value={draft.procuredTonnes}
          error={errors.procuredVolumeKg}
          help="Up to three decimal places, for example 80 or 80.5."
          onChange={(event) =>
            change({ procuredTonnes: event.target.value }, ["procuredVolumeKg"])
          }
        />
        <TextField
          label="Sold to date, tonnes"
          inputMode="decimal"
          value={draft.soldTonnes}
          error={errors.soldVolumeKg}
          help="Cannot be more than procured."
          onChange={(event) =>
            change({ soldTonnes: event.target.value }, ["soldVolumeKg"])
          }
        />
      </FormSection>

      <FormSection
        title="Milestones"
        description="Tick each milestone this visit found complete, with the date it was completed."
      >
        <ul className="flex flex-col divide-y">
          {milestones.map((milestone) => {
            const ticked = milestone.id in draft.completed;
            const index = tickedOrder.indexOf(milestone.id);
            const checkboxId = `completed-${milestone.id}`;
            return (
              <li
                key={milestone.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
              >
                <label
                  htmlFor={checkboxId}
                  className="flex items-start gap-3 text-body"
                >
                  <input
                    id={checkboxId}
                    type="checkbox"
                    className="mt-0.5 size-4 accent-primary"
                    checked={ticked}
                    onChange={(event) =>
                      setCompletion(
                        milestone.id,
                        event.target.checked ? draft.visitedOn : null,
                      )
                    }
                  />
                  <span className="flex flex-col">
                    {milestone.title}
                    <span className="text-caption text-muted-foreground">
                      Due {formatDate(milestone.dueOn)}
                    </span>
                  </span>
                </label>
                {ticked && (
                  <DateField
                    label={`Completed on, ${milestone.title}`}
                    value={draft.completed[milestone.id] ?? ""}
                    error={
                      errors[`milestones.${index}.completedOn`] ??
                      errors[`milestones.${index}.milestoneId`]
                    }
                    help="Not after the visit."
                    onChange={(value) => setCompletion(milestone.id, value)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </FormSection>

      <div className="flex justify-end gap-3">
        <Button variant="quiet" render={<Link href={back} />}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {report ? "Save draft" : "Save as draft"}
        </Button>
      </div>
    </form>
  );
}

/** The edit page: loads the report, then the same form with its draft. */
export function DraftEditor({
  transactionId,
  reportId,
}: {
  transactionId: string;
  reportId: string;
}) {
  const report = useReport(reportId);
  if (report.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <DetailsSkeleton rows={2} />
        <DetailsSkeleton rows={4} />
        <DetailsSkeleton rows={3} />
      </div>
    );
  }
  if (report.isError) {
    return (
      <Card>
        <ErrorState
          title="This draft could not be loaded"
          description="It may not exist, or the connection failed. Go back to the report and try again."
          action={
            <Button
              variant="secondary"
              render={
                <Link
                  href={`/prudent/transactions/${transactionId}/reports/${reportId}`}
                />
              }
            >
              Back to the report
            </Button>
          }
        />
      </Card>
    );
  }
  return <ReportForm transactionId={transactionId} report={report.data} />;
}
