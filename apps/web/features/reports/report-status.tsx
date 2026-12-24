import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";
import type { ReportVersion } from "./reports-queries";

const STATUSES: Record<
  ReportVersion["status"],
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: "Draft", variant: "neutral" },
  in_review: { label: "In review", variant: "warning" },
  verified: { label: "Verified", variant: "info" },
  published: { label: "Published", variant: "success" },
  superseded: { label: "Superseded", variant: "outline" },
};

export function ReportStatus({ status }: { status: ReportVersion["status"] }) {
  const { label, variant } = STATUSES[status];
  return <Badge variant={variant}>{label}</Badge>;
}
