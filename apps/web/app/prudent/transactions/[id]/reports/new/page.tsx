import { FormPage } from "@prudent/ui/components/form-page";
import { PageHeader } from "@prudent/ui/components/page-header";
import { ReportForm } from "@/features/reports/report-form";

export const metadata = { title: "New report | Prudent Monitoring" };

export default async function NewReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <FormPage>
      <PageHeader
        title="New report"
        description="Record a site visit. It is saved as a draft; figures change only once a verifier publishes it."
      />
      <ReportForm transactionId={id} />
    </FormPage>
  );
}
