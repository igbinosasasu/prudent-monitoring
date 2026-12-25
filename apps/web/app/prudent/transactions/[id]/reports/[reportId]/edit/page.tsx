import { FormPage } from "@prudent/ui/components/form-page";
import { PageHeader } from "@prudent/ui/components/page-header";
import { DraftEditor } from "@/features/reports/report-form";

export const metadata = { title: "Edit draft | Prudent Monitoring" };

export default async function EditDraftPage({
  params,
}: {
  params: Promise<{ id: string; reportId: string }>;
}) {
  const { id, reportId } = await params;
  return (
    <FormPage>
      <PageHeader
        title="Edit draft"
        description="Only the author changes a draft. Submit it from the report page when it is ready."
      />
      <DraftEditor transactionId={id} reportId={reportId} />
    </FormPage>
  );
}
