"use client";

import { lagosToday } from "@prudent/domain";
import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Modal } from "@prudent/ui/components/modal";
import { SelectField } from "@prudent/ui/components/select";
import { TextAreaField } from "@prudent/ui/components/text-field";
import { formatDate } from "@prudent/ui/lib/format";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { useFocusFirstError } from "@/features/forms/use-focus-first-error";
import type { Portal } from "@/features/session/portals";
import {
  useAddRecommendation,
  useCompleteRecommendation,
  type Alert,
  type Recommendation,
  type RecommendationInput,
} from "./risks-queries";

const RESPONSIBLE: Record<Recommendation["responsibleParty"], string> = {
  investee: "The investee",
  investor: "The investors",
  prudent: "Prudent",
};

const STATES: Record<
  Recommendation["state"],
  { label: string; variant: BadgeVariant }
> = {
  open: { label: "Open", variant: "neutral" },
  overdue: { label: "Overdue", variant: "destructive" },
  completed: { label: "Completed", variant: "success" },
};

/** What Prudent recommends on an alert; only Prudent adds or completes them. */
export function RecommendationList({
  alert,
  portal,
}: {
  alert: Alert;
  portal: Portal;
}) {
  const [adding, setAdding] = useState(false);
  const canAdd = portal === "prudent" && alert.status === "open";
  if (alert.recommendations.length === 0 && !canAdd) return null;
  return (
    <section className="flex flex-col gap-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-label">Recommendations</h4>
        {canAdd && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-4" />
            Add recommendation
          </Button>
        )}
      </div>
      {alert.recommendations.length === 0 ? (
        <p className="text-body text-muted-foreground">
          None yet. Add the action that would close this risk, who is
          responsible and by when.
        </p>
      ) : (
        <ul className="flex flex-col divide-y">
          {alert.recommendations.map((recommendation) => (
            <RecommendationRow
              key={recommendation.id}
              recommendation={recommendation}
              portal={portal}
            />
          ))}
        </ul>
      )}
      {canAdd && (
        <AddRecommendationPanel
          alertId={alert.id}
          open={adding}
          onOpenChange={setAdding}
        />
      )}
    </section>
  );
}

function RecommendationRow({
  recommendation,
  portal,
}: {
  recommendation: Recommendation;
  portal: Portal;
}) {
  const complete = useCompleteRecommendation();
  const [problem, setProblem] = useState<string | null>(null);
  const state = STATES[recommendation.state];

  async function handleComplete() {
    setProblem(null);
    try {
      await complete.mutateAsync(recommendation.id);
    } catch (error) {
      setProblem(apiProblem(error).message);
    }
  }

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-body">{recommendation.action}</p>
        <Badge variant={state.variant}>{state.label}</Badge>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
        <span>
          {RESPONSIBLE[recommendation.responsibleParty]} is responsible
        </span>
        <span>
          {recommendation.completedAt
            ? `Completed ${formatDate(recommendation.completedAt.slice(0, 10))}`
            : `Due ${formatDate(recommendation.dueOn)}`}
        </span>
        <span>Recommended by {recommendation.createdBy}</span>
      </p>
      {portal === "prudent" && recommendation.state !== "completed" && (
        <Button
          variant="quiet"
          className="w-fit"
          disabled={complete.isPending}
          onClick={() => void handleComplete()}
        >
          Mark completed
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-caption text-destructive">
          {problem}
        </p>
      )}
    </li>
  );
}

function AddRecommendationPanel({
  alertId,
  open,
  onOpenChange,
}: {
  alertId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const add = useAddRecommendation(alertId);
  const [action, setAction] = useState("");
  const [responsibleParty, setResponsibleParty] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const form = useFocusFirstError<HTMLFormElement>(
    Object.keys(errors).length,
    attempt,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (action.trim() === "") found.action = "Say what should be done.";
    if (!isResponsible(responsibleParty)) {
      found.responsibleParty = "Choose who is responsible.";
    }
    if (dueOn === "") found.dueOn = "Choose a due date.";
    setAttempt((count) => count + 1);
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0 || !isResponsible(responsibleParty)) {
      return;
    }
    try {
      await add.mutateAsync({ action: action.trim(), responsibleParty, dueOn });
      setAction("");
      setResponsibleParty("");
      setDueOn("");
      onOpenChange(false);
    } catch (error) {
      const problem = apiProblem(error);
      setErrors(problem.fields);
      setMessage(problem.message);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Add a recommendation"
      description="The transaction's investors and investee can read it. It shows as overdue once the due date passes."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="recommendation-form"
            disabled={add.isPending}
          >
            {add.isPending ? "Saving" : "Add recommendation"}
          </Button>
        </>
      }
    >
      <form
        id="recommendation-form"
        ref={form}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-5 pb-4"
      >
        {message && (
          <p role="alert" className="text-body text-destructive">
            {message}
          </p>
        )}
        <TextAreaField
          label="Action"
          rows={4}
          maxLength={2000}
          value={action}
          error={errors.action}
          onChange={(event) => setAction(event.target.value)}
        />
        <SelectField
          label="Responsible"
          placeholder="Choose who"
          options={Object.entries(RESPONSIBLE).map(([value, label]) => ({
            value,
            label,
          }))}
          value={responsibleParty}
          error={errors.responsibleParty}
          onValueChange={(value) => setResponsibleParty(value)}
        />
        <DateField
          label="Due"
          min={lagosToday(new Date())}
          value={dueOn}
          error={errors.dueOn}
          onChange={(value) => setDueOn(value)}
        />
      </form>
    </Modal>
  );
}

function isResponsible(
  value: string,
): value is RecommendationInput["responsibleParty"] {
  return value === "investee" || value === "investor" || value === "prudent";
}
