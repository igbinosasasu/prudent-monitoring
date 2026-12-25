"use client";

import { Card } from "@prudent/ui/components/card";
import { cn } from "@prudent/ui/lib/utils";
import { useLayoutEffect, useRef, useState } from "react";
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
  const scroller = useRef<HTMLDivElement>(null);
  const [earlier, setEarlier] = useState(false);

  // A long timeline scrolls inside its card, opened at the newest event,
  // which is the one a reader came for. The fade says more lies above.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
    setEarlier(element.scrollTop > 0);
  }, [history]);

  if (history.length === 0) return null;
  return (
    <Card>
      <div className="flex flex-col gap-4">
        <h2 id="report-timeline" className="text-section-title">
          Timeline
        </h2>
        <div
          ref={scroller}
          role="region"
          aria-labelledby="report-timeline"
          tabIndex={0}
          onScroll={(event) => setEarlier(event.currentTarget.scrollTop > 0)}
          className={cn(
            "-mx-1 max-h-[420px] overflow-y-auto overscroll-contain rounded-inner px-1",
            earlier &&
              "[mask-image:linear-gradient(to_bottom,transparent,black_48px)]",
          )}
        >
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
      </div>
    </Card>
  );
}
