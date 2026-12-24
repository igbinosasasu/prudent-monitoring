import { cn } from "../lib/utils";
import { formatCover } from "../lib/format";

export type CoverReading =
  | { known: true; coverHundredths: number; low: boolean }
  | { known: false; reason: string };

// The bar runs from 0 to 2.0 times what is owed, so the mark at 1.0, where
// selling the stock just repays the debt, sits in the middle.
const SCALE_HUNDREDTHS = 200;

/** Stock cover: the figure, the word for its state and a bar marked at 1.0. */
export function CoverMeter({
  cover,
  className,
}: {
  cover: CoverReading;
  className?: string;
}) {
  if (!cover.known) {
    return (
      <span className={cn("flex flex-col gap-1", className)}>
        <span className="text-figure">-</span>
        <span className="text-caption text-muted-foreground">
          {cover.reason}
        </span>
      </span>
    );
  }
  const filled =
    Math.min(cover.coverHundredths, SCALE_HUNDREDTHS) / SCALE_HUNDREDTHS;
  return (
    <span className={cn("flex flex-col gap-2", className)}>
      <span className="flex items-baseline gap-2">
        <span className="text-figure tabular-nums">
          {formatCover(cover.coverHundredths)}
        </span>
        <span
          className={cn(
            "text-label",
            cover.low ? "text-destructive" : "text-success",
          )}
        >
          {cover.low ? "Low" : "Covered"}
        </span>
      </span>
      <span
        aria-hidden
        className="relative h-1 w-full rounded-full bg-secondary"
      >
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            cover.low ? "bg-destructive" : "bg-success",
          )}
          style={{ width: `${filled * 100}%` }}
        />
        <span className="absolute -top-1 left-1/2 h-3 w-px bg-foreground" />
      </span>
    </span>
  );
}
