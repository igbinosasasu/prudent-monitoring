import { PageHeader } from "@prudent/ui/components/page-header";
import { Suspense } from "react";
import { ActivityPage } from "@/features/portfolio/activity-page";

export const metadata = { title: "Activity | Prudent Monitoring" };

export default function PrudentActivityPage() {
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Activity"
        description="Who did what and when, newest first: the audit trail in plain words."
      />
      <Suspense>
        <ActivityPage />
      </Suspense>
    </div>
  );
}
