import { PageHeader } from "@prudent/ui/components/page-header";
import { TransactionList } from "@/features/transactions/transaction-list";

export const metadata = { title: "Transactions | Prudent Monitoring" };

export default function InvesteeHomePage() {
  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title="Transactions"
        description="Your business's transactions, with the principal still owed to your investors."
      />
      <TransactionList portal="investee" />
    </div>
  );
}
