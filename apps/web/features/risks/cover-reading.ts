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
  no_price: "No market price in naira yet, so the stock cannot be valued.",
};

export type CoverUnknownReason = keyof typeof UNKNOWN_REASONS;

/** Why cover cannot be worked out, in a sentence. */
export function coverUnknownSentence(reason: CoverUnknownReason): string {
  return UNKNOWN_REASONS[reason];
}

export function coverReading(cover: Cover): CoverReading {
  return cover.known
    ? cover
    : { known: false, reason: UNKNOWN_REASONS[cover.reason] };
}
