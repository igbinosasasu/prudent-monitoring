import { Suspense } from "react";
import { ReportReview } from "@/features/reports/report-review";

export const metadata = { title: "Report | Prudent Monitoring" };

export default async function InvesteeReportPage({
  params,
}: {
  params: Promise<{ id: string; reportId: string }>;
}) {
  const { id, reportId } = await params;
  return (
    <Suspense>
      <ReportReview portal="investee" transactionId={id} reportId={reportId} />
    </Suspense>
  );
}
