"use client";

import { SelectField } from "@prudent/ui/components/select";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransactions } from "@/features/transactions/transactions-queries";
import { ActivityList } from "./activity-list";

const ALL = "all";

/** Every event, 20 to a page, narrowed to one transaction through ?transaction=. */
export function ActivityPage() {
  const router = useRouter();
  const pathname = usePathname();
  const transactionId = useSearchParams().get("transaction");
  const transactions = useTransactions();

  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-sm">
        <SelectField
          label="Transaction"
          placeholder="Choose a transaction"
          options={[
            { value: ALL, label: "Every transaction" },
            ...(transactions.data ?? []).map((transaction) => ({
              value: transaction.id,
              label: `${transaction.reference} · ${transaction.title}`,
            })),
          ]}
          value={transactionId ?? ALL}
          onValueChange={(value) =>
            router.replace(
              value === ALL ? pathname : `${pathname}?transaction=${value}`,
              { scroll: false },
            )
          }
        />
      </div>
      {/* Keyed so a new filter starts again at the first page. */}
      <ActivityList
        key={transactionId ?? "all"}
        transactionId={transactionId}
        pageSize={16}
        paged
      />
    </div>
  );
}
