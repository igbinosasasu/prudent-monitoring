import { Suspense } from "react";
import { TransactionDetail } from "@/features/transactions/transaction-detail";

export const metadata = { title: "Transaction | Prudent Monitoring" };

export default async function InvestorTransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense>
      <TransactionDetail portal="investor" id={id} />
    </Suspense>
  );
}
