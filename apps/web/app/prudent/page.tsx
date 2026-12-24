import { PageHeader } from "@prudent/ui/components/page-header";
import { TransactionList } from "@/features/transactions/transaction-list";

export const metadata = { title: "Transactions | Prudent Monitoring" };

export default function PrudentHomePage() {
  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title="Transactions"
        description="Every transaction Prudent monitors, with what is still owed across all investors."
      />
      <TransactionList portal="prudent" />
    </div>
  );
}
