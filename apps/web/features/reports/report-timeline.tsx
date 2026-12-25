import { Card } from "@prudent/ui/components/card";
import type { ReportDetail } from "./reports-queries";

type ReportEvent = ReportDetail["history"][number];

const WHEN = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

const SAYS: Record<ReportEvent["kind"], string> = {
  created: "Written",
  amendment_started: "Amendment started",
  submitted: "Submitted for checking",
  resubmitted: "Resubmitted",
  sent_back: "Sent back",
  verified: "Verified",
  published: "Published",
};

/**
 * What happened to the report, oldest first. The API decides what each reader
 * may see: Prudent gets the whole audit trail, others only published facts.
 */
export function ReportTimeline({ history }: { history: ReportEvent[] }) {
  if (history.length === 0) return null;
  return (
    <Card>
      <div className="flex flex-col gap-4">
        <h2 className="text-section-title">Timeline</h2>
        <ol className="flex flex-col">
          {history.map((event, index) => (
            <li
              key={`${event.kind}-${event.version}-${event.at}`}
              className="relative flex gap-3 pb-4 last:pb-0"
            >
              <span aria-hidden className="flex flex-col items-center">
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${event.kind === "sent_back" ? "bg-warning" : event.kind === "published" ? "bg-success" : "bg-border"}`}
                />
                {index < history.length - 1 && (
                  <span className="mt-1 w-px flex-1 bg-border" />
                )}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-body">
                  {SAYS[event.kind]}
                  <span className="text-muted-foreground">
                    {" "}
                    · version {event.version}
                    {event.round !== null &&
                      event.round > 1 &&
                      `, round ${event.round}`}
                  </span>
                </p>
                <p className="text-caption text-muted-foreground">
                  {event.by ? `${event.by.name}, ` : ""}
                  {WHEN.format(new Date(event.at))}
                </p>
                {event.note && (
                  <p className="mt-1 rounded-inner bg-secondary px-3 py-2 text-caption whitespace-pre-line">
                    {event.note}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}
