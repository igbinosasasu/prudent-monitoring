import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

// The icon carries the colour so the message stays readable body text, and the
// retry button keeps its normal look instead of sitting on a red fill.
export function ErrorState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="flex items-start gap-3">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive-muted text-destructive">
        <CircleAlert aria-hidden className="size-4.5" />
      </span>
      <div className="flex flex-col items-start gap-1 pt-1.5">
        <p className="text-label text-foreground">{title}</p>
        <p className="text-body text-muted-foreground">{description}</p>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}
