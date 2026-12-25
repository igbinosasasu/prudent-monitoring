"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { formatDate } from "@prudent/ui/lib/format";
import { usePastDeals, type PastDeal } from "./transactions-queries";

const STATUS: Record<PastDeal["status"], string> = {
  active: "Active",
  completed: "Completed",
  cancelled: "Cancelled",
};

/**
 * An investee's last five deals, any of which can start the new one. Shows
 * nothing while there are none, so a first deal has no empty box.
 */
export function PastDeals({
  investeeId,
  onUse,
}: {
  investeeId: string;
  onUse: (deal: PastDeal) => void;
}) {
  const deals = usePastDeals(investeeId);

  if (deals.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-4 w-40 rounded-inner" />
        <Skeleton className="h-16 w-full rounded-inner" />
      </div>
    );
  }
  if (deals.isError || deals.data.length === 0) return null;

  return (
    <section aria-labelledby="past-deals" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 id="past-deals" className="text-label">
          Start from a past deal
        </h3>
        <p className="text-caption text-muted-foreground">
          Copies the investors, commodity, location, activity, shortfall alert
          and milestone titles. Amounts, prices and dates are never copied: they
          must be agreed again.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {deals.data.map((deal) => (
          <li
            key={deal.id}
            className="flex flex-col gap-3 rounded-inner bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="flex flex-wrap items-center gap-2 text-body">
                <span className="truncate">{deal.title}</span>
                <Badge variant={deal.status === "active" ? "info" : "neutral"}>
                  {STATUS[deal.status]}
                </Badge>
              </p>
              <p className="text-caption text-muted-foreground">
                {deal.commodity.name} · {formatDate(deal.startsOn)} ·{" "}
                {deal.investors.map((investor) => investor.name).join(", ")}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="w-fit shrink-0"
              onClick={() => onUse(deal)}
            >
              Use this deal
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
