import { isCalendarDate } from "./lagos-date.js";
import type { TermsProblem } from "./transaction-terms.js";

export interface ReportContent {
  visitedOn: string;
  procuredVolumeKg: number;
  soldVolumeKg: number;
  completions: readonly { milestoneId: string; completedOn: string }[];
}

/**
 * What a report must meet beyond each field's format: the visit has happened,
 * nothing is completed after the visit, sales come out of what was procured,
 * and each milestone is completed once.
 */
export function reportProblems(
  report: ReportContent,
  today: string,
): TermsProblem[] {
  const problems: TermsProblem[] = [];
  const visitIsDate = isCalendarDate(report.visitedOn);
  if (!visitIsDate) {
    problems.push({ path: "visitedOn", problem: "Enter a real date." });
  } else if (report.visitedOn > today) {
    problems.push({
      path: "visitedOn",
      problem: "The visit date cannot be in the future.",
    });
  }
  if (report.soldVolumeKg > report.procuredVolumeKg) {
    problems.push({
      path: "soldVolumeKg",
      problem: "Sold cannot be more than procured.",
    });
  }
  const seen = new Set<string>();
  report.completions.forEach((completion, index) => {
    const at = `milestones.${index}`;
    if (seen.has(completion.milestoneId)) {
      problems.push({
        path: `${at}.milestoneId`,
        problem: "This milestone is already listed.",
      });
    }
    seen.add(completion.milestoneId);
    if (!isCalendarDate(completion.completedOn)) {
      problems.push({
        path: `${at}.completedOn`,
        problem: "Enter a real date.",
      });
    } else if (visitIsDate && completion.completedOn > report.visitedOn) {
      problems.push({
        path: `${at}.completedOn`,
        problem: "A completion date cannot be after the visit.",
      });
    }
  });
  return problems;
}
