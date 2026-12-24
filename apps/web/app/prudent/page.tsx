import { Button } from "@prudent/ui/components/button";
import { PageHeader } from "@prudent/ui/components/page-header";
import { Plus } from "lucide-react";
import Link from "next/link";
import { AwaitingVerification } from "@/features/reports/awaiting-verification";
import { TransactionList } from "@/features/transactions/transaction-list";

export const metadata = { title: "Transactions | Prudent Monitoring" };

export default function PrudentHomePage() {
  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title="Transactions"
        description="Every transaction Prudent monitors, with what is still owed across all investors."
        action={
          <Button render={<Link href="/prudent/transactions/new" />}>
            <Plus aria-hidden className="size-4" />
            New transaction
          </Button>
        }
      />
      <AwaitingVerification />
      <TransactionList portal="prudent" />
    </div>
  );
}
