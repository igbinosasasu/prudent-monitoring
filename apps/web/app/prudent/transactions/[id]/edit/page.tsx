import { EditTransaction } from "@/features/transactions/edit-transaction";

export const metadata = { title: "Edit transaction | Prudent Monitoring" };

export default async function EditTransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditTransaction id={id} />;
}
