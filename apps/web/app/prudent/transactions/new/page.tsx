import { PageHeader } from "@prudent/ui/components/page-header";
import { TransactionForm } from "@/features/transactions/transaction-form";

export const metadata = { title: "New transaction | Prudent Monitoring" };

export default function NewTransactionPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <PageHeader
        title="New transaction"
        description="Who is involved, what the money is for, the amounts, and the milestones the investee must meet."
      />
      <TransactionForm />
    </div>
  );
}
