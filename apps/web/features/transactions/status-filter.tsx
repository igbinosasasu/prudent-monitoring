"use client";

import { Badge } from "@prudent/ui/components/badge";

export type StatusChoice = "all" | "active" | "completed";

const CHOICES: { value: StatusChoice; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
];

type Status = "active" | "completed" | "cancelled";

/** The rows a choice keeps. */
export function byStatus<Row extends { status: Status }>(
  rows: readonly Row[],
  choice: StatusChoice,
): Row[] {
  return choice === "all"
    ? [...rows]
    : rows.filter((row) => row.status === choice);
}

/** All, Active or Completed, as one row of toggles. */
export function StatusFilter({
  value,
  onChange,
}: {
  value: StatusChoice;
  onChange: (value: StatusChoice) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Show transactions"
      className="inline-flex w-fit rounded-field bg-secondary p-1"
    >
      {CHOICES.map((choice) => (
        <button
          key={choice.value}
          type="button"
          aria-pressed={value === choice.value}
          onClick={() => onChange(choice.value)}
          className="min-h-9 rounded-inner px-3 text-label text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-card pointer-coarse:min-h-11"
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

/** "Active", or "Completed 3 Jan 2027" with the Lagos day it closed. */
export function TransactionStatus({
  status,
  completedAt,
}: {
  status: Status;
  completedAt: string | null;
}) {
  if (status === "completed" && completedAt) {
    return (
      <Badge variant="neutral">
        Completed {DAY.format(new Date(completedAt))}
      </Badge>
    );
  }
  return (
    <Badge variant={status === "active" ? "info" : "outline"}>
      {status === "active" ? "Active" : "Cancelled"}
    </Badge>
  );
}
