import { Badge } from "./badge";

type PriceOrigin = "live" | "recorded" | "simulated";

const ORIGIN_LABELS: Record<PriceOrigin, string> = {
  live: "Live feed",
  recorded: "Recorded",
  simulated: "Simulated",
};

/** Where a price came from, in words, followed by its source and age. */
export function PriceOriginBadge({
  origin,
  source,
  age,
}: {
  origin: PriceOrigin;
  source: string;
  age: string;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {origin === "live" ? (
        <Badge variant="success" className="gap-1.5">
          {/* A pulse, like a signal, for a price that updates by itself. It
              stops for people who ask for less motion. */}
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
            <span className="relative size-2 rounded-full bg-success" />
          </span>
          {ORIGIN_LABELS[origin]}
        </Badge>
      ) : (
        <Badge variant={origin === "recorded" ? "info" : "outline"}>
          {ORIGIN_LABELS[origin]}
        </Badge>
      )}
      <span className="text-caption text-muted-foreground">
        {source}, {age}
      </span>
    </span>
  );
}
