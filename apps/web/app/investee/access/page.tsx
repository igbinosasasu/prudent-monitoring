import { PageHeader } from "@prudent/ui/components/page-header";
import { AccessList } from "@/features/portfolio/access-list";

export const metadata = { title: "Access | Prudent Monitoring" };

export default function InvesteeAccessPage() {
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Access"
        description="Which investors can see your records, for which transaction and contract dates."
      />
      <AccessList />
    </div>
  );
}
