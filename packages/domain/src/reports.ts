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
  // A verifier may still send back a verified version, before publishing.
  verified: ["published", "draft"],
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
  publishedAt: Date;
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
        report.publishedAt.getTime() > current.publishedAt.getTime())
    ) {
      current = report;
    }
  }
  return current;
}
