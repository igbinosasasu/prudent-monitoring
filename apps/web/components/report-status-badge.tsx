import { Badge, type BadgeVariant } from "@prudent/ui/components/badge";

export type ReportStatus =
  "draft" | "in_review" | "verified" | "published" | "superseded";

const presentation: Record<
  ReportStatus,
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: "Draft", variant: "neutral" },
  in_review: { label: "In review", variant: "warning" },
  verified: { label: "Verified", variant: "info" },
  published: { label: "Published", variant: "success" },
  superseded: { label: "Superseded", variant: "outline" },
};

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const { label, variant } = presentation[status];
  return <Badge variant={variant}>{label}</Badge>;
}
