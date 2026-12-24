import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export function StatStrip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-y-5 rounded-card bg-card px-1 py-5 shadow-card sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:py-6",
        className,
      )}
    >
      {children}
    </dl>
  );
}

export function Stat({
  label,
  figure,
  context,
}: {
  label: string;
  figure: ReactNode;
  context: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 px-4 not-last:border-r max-sm:nth-[2n]:border-r-0 sm:px-5">
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className="text-figure">{figure}</dd>
      <dd className="text-caption text-muted-foreground">{context}</dd>
    </div>
  );
}
