import type { CoverReading } from "@prudent/ui/components/cover-meter";
import type { TransactionDetail } from "@/features/transactions/transactions-queries";

type Cover = TransactionDetail["monitoring"]["cover"];

const UNKNOWN_REASONS: Record<
  Extract<Cover, { known: false }>["reason"],
  string
> = {
  no_published_report: "No report has been published yet.",
  nothing_outstanding: "Nothing is owed.",
  all_sold: "All stock has been sold.",
  no_price: "No market price is stored yet, so the stock cannot be valued.",
};

export function coverReading(cover: Cover): CoverReading {
  return cover.known
    ? cover
    : { known: false, reason: UNKNOWN_REASONS[cover.reason] };
}
