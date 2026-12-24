"use client";

import { SelectField } from "@prudent/ui/components/text-field";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransactions } from "@/features/transactions/transactions-queries";
import { ActivityList } from "./activity-list";

const ALL = "all";

/** The newest 200 events, narrowed to one transaction through ?transaction=. */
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
          onChange={(event) =>
            router.replace(
              event.target.value === ALL
                ? pathname
                : `${pathname}?transaction=${event.target.value}`,
              { scroll: false },
            )
          }
        />
      </div>
      <ActivityList transactionId={transactionId} limit={200} />
    </div>
  );
}
