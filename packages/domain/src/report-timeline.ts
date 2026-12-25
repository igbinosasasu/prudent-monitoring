export type ReportEventKind =
  | "created"
  | "amendment_started"
  | "submitted"
  | "resubmitted"
  | "sent_back"
  | "verified"
  | "published";

export interface ReportAuditEntry {
  /** The audit action, such as report.submitted. */
  action: string;
  version: number;
}

export type TimelineEntry<Entry extends ReportAuditEntry> = Entry & {
  kind: ReportEventKind;
  /** Which check of this version the event belongs to; null before the first. */
  round: number | null;
};

const KINDS: Readonly<Record<string, ReportEventKind>> = {
  "report.created": "created",
  "report.amendment_started": "amendment_started",
  "report.submitted": "submitted",
  "report.sent_back": "sent_back",
  "report.verified": "verified",
  "report.published": "published",
};

/**
 * A report's story from its audit trail, oldest first. The version number
 * moves only when a published report is amended, so a version sent back and
 * submitted again is told apart by its round: round 2 is its second check.
 */
export function reportTimeline<Entry extends ReportAuditEntry>(
  entries: readonly Entry[],
): TimelineEntry<Entry>[] {
  const rounds = new Map<number, number>();
  return entries.flatMap((entry): TimelineEntry<Entry>[] => {
    const kind = KINDS[entry.action];
    if (kind === undefined) return [];
    const before = rounds.get(entry.version) ?? 0;
    if (kind === "submitted") {
      rounds.set(entry.version, before + 1);
      return [
        {
          ...entry,
          kind: before === 0 ? "submitted" : "resubmitted",
          round: before + 1,
        },
      ];
    }
    return [{ ...entry, kind, round: before === 0 ? null : before }];
  });
}

/** How many times a version has been submitted: its current round. */
export function submissionRound(
  entries: readonly ReportAuditEntry[],
  version: number,
): number {
  return entries.filter(
    (entry) => entry.action === "report.submitted" && entry.version === version,
  ).length;
}
