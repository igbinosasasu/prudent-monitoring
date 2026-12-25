import { cn } from "../lib/utils";

/**
 * Prudent Monitoring's mark: a rising line that ends in a tick, for a figure
 * watched and checked, on a rounded brand square.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden
      focusable="false"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="9" className="fill-brand" />
      <path
        d="M7 17.5 11 13.5l4 4 3.5 3.5 7-10"
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-card"
      />
    </svg>
  );
}

/** The mark with the product name beside it. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-section-title whitespace-nowrap">
        Prudent Monitoring
      </span>
    </span>
  );
}
