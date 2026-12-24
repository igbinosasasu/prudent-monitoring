import { PageHeader } from "@prudent/ui/components/page-header";
import { TransactionList } from "@/features/transactions/transaction-list";

export const metadata = { title: "Transactions | Prudent Monitoring" };

export default function InvestorHomePage() {
  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title="Transactions"
        description="Transactions you have invested in, with the principal still owed to you."
      />
      <TransactionList portal="investor" />
    </div>
  );
}
