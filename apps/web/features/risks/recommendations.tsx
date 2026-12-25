"use client";

import { lagosToday } from "@prudent/domain";
import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { DateField } from "@prudent/ui/components/date-field";
import { Modal } from "@prudent/ui/components/modal";
import { SelectField } from "@prudent/ui/components/select";
import { TextAreaField } from "@prudent/ui/components/text-field";
import { formatDate } from "@prudent/ui/lib/format";
import { Hint } from "@prudent/ui/components/app-shell";
import { cn } from "@prudent/ui/lib/utils";
import { Check, CircleCheck, Plus } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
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

const TO_ACT: Record<Recommendation["responsibleParty"], string> = {
  investee: "Investee to act",
  investor: "Investors to act",
  prudent: "Prudent to act",
};

const DUE: Record<Recommendation["state"], BadgeVariant> = {
  open: "neutral",
  overdue: "destructive",
  completed: "success",
};

function dueWords(recommendation: Recommendation): string {
  if (recommendation.completedAt) {
    return `Completed ${formatDate(recommendation.completedAt.slice(0, 10))}`;
  }
  return recommendation.state === "overdue"
    ? `Overdue since ${formatDate(recommendation.dueOn)}`
    : `Due ${formatDate(recommendation.dueOn)}`;
}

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
        <ul className="flex flex-col gap-2">
          {alert.recommendations.map((recommendation) => (
            <li key={recommendation.id}>
              <RecommendationCard
                recommendation={recommendation}
                canComplete={portal === "prudent"}
              />
            </li>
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

/**
 * One recommendation as a task: a round check on the left (a button for
 * Prudent, a plain mark for everyone else), the action, then who and when.
 * The investee home shows the same card, with the transaction below.
 */
export function RecommendationCard({
  recommendation,
  canComplete,
  footer,
}: {
  recommendation: Recommendation;
  canComplete: boolean;
  footer?: ReactNode;
}) {
  const complete = useCompleteRecommendation();
  const [problem, setProblem] = useState<string | null>(null);
  const done = recommendation.state === "completed";

  async function handleComplete() {
    setProblem(null);
    try {
      await complete.mutateAsync(recommendation.id);
    } catch (error) {
      setProblem(apiProblem(error).message);
    }
  }

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-field border p-4",
        done && "bg-secondary",
      )}
    >
      {done ? (
        <CircleCheck
          aria-hidden
          className="mt-px size-6 shrink-0 fill-success text-card"
        />
      ) : canComplete ? (
        <Hint label="Mark completed" side="top">
          <button
            type="button"
            aria-label={`Mark completed: ${recommendation.action}`}
            disabled={complete.isPending}
            onClick={() => void handleComplete()}
            className="group -m-2.5 flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
          >
            <span className="flex size-6 items-center justify-center rounded-full border-2 border-input transition-colors group-hover:border-success group-hover:bg-success-muted">
              <Check
                aria-hidden
                className="size-3.5 text-success opacity-0 group-hover:opacity-100"
              />
            </span>
          </button>
        </Hint>
      ) : (
        <span
          aria-hidden
          className={cn(
            "mt-px size-6 shrink-0 rounded-full border-2",
            recommendation.state === "overdue"
              ? "border-destructive"
              : "border-input",
          )}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className={cn("text-body", done && "text-muted-foreground")}>
          {recommendation.action}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {TO_ACT[recommendation.responsibleParty]}
          </Badge>
          <Badge variant={DUE[recommendation.state]}>
            {dueWords(recommendation)}
          </Badge>
          <span className="text-caption text-muted-foreground">
            Recommended by {recommendation.createdBy}
          </span>
        </div>
        {footer}
        {problem && (
          <p role="alert" className="text-caption text-destructive">
            {problem}
          </p>
        )}
      </div>
    </div>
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
