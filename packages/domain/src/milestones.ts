export type MilestoneState = "completed" | "upcoming" | "overdue";

// Completion comes from published reports only. Taking the earliest date means
// a later report that leaves the milestone out cannot undo a verified
// completion. Dates are YYYY-MM-DD, so they compare as strings.
export function milestoneCompletedOn(
  publishedCompletionDates: readonly string[],
): string | null {
  let earliest: string | null = null;
  for (const date of publishedCompletionDates) {
    if (earliest === null || date < earliest) earliest = date;
  }
  return earliest;
}

export function milestoneState(
  dueOn: string,
  completedOn: string | null,
  today: string,
): MilestoneState {
  if (completedOn !== null) return "completed";
  return today > dueOn ? "overdue" : "upcoming";
}
