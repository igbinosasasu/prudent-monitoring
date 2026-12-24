export const REPORT_STATUSES = [
  "draft",
  "in_review",
  "verified",
  "published",
  "superseded",
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

const allowedChanges: Record<ReportStatus, readonly ReportStatus[]> = {
  draft: ["in_review"],
  in_review: ["verified", "draft"],
  verified: ["published"],
  published: ["superseded"],
  superseded: [],
};

export function canChangeReportStatus(
  from: ReportStatus,
  to: ReportStatus,
): boolean {
  return allowedChanges[from].includes(to);
}

export interface PublishedReport {
  /** Calendar date, YYYY-MM-DD. */
  visitedOn: string;
  createdAt: Date;
}

// Ordered by when the visit happened, not when it was published: figures from
// an older visit that is published late must not replace newer ones.
export function currentReport<T extends PublishedReport>(
  publishedReports: readonly T[],
): T | null {
  let current: T | null = null;
  for (const report of publishedReports) {
    if (
      current === null ||
      report.visitedOn > current.visitedOn ||
      (report.visitedOn === current.visitedOn &&
        report.createdAt.getTime() > current.createdAt.getTime())
    ) {
      current = report;
    }
  }
  return current;
}
