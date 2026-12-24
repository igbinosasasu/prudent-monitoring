import { cn } from "../lib/utils";
import { formatNaira, splitNairaSummary, type MoneyStyle } from "../lib/money";

type MoneyFigureProps = {
  kobo: number;
  style: MoneyStyle;
  traceable?: boolean;
  className?: string;
};

// A traceable figure opens the records it was calculated from, so it carries the
// dotted underline that marks it as a way in.
export function MoneyFigure({
  kobo,
  style,
  traceable = false,
  className,
}: MoneyFigureProps) {
  const traceableClass =
    traceable &&
    "underline decoration-muted-foreground decoration-dotted decoration-1 underline-offset-4 transition-colors duration-150 hover:decoration-foreground";

  if (style === "detail") {
    return (
      <span className={cn("tabular-nums", traceableClass, className)}>
        {formatNaira(kobo, "detail")}
      </span>
    );
  }

  const { amount, unit } = splitNairaSummary(kobo);
  return (
    <span className={cn("tabular-nums", traceableClass, className)}>
      {amount}
      {unit && (
        <span className="ml-px text-[0.62em] text-muted-foreground">
          {unit}
        </span>
      )}
    </span>
  );
}
