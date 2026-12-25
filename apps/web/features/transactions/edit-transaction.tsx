"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { ErrorState } from "@prudent/ui/components/error-state";
import { FormPage } from "@prudent/ui/components/form-page";
import { PageHeader } from "@prudent/ui/components/page-header";
import Link from "next/link";
import { isNotFound } from "@/features/api-errors/api-problem";
import { NotFound } from "@/features/not-found/not-found";
import { TransactionForm, TransactionFormSkeleton } from "./transaction-form";
import { useTransaction } from "./transactions-queries";

export function EditTransaction({ id }: { id: string }) {
  const transaction = useTransaction(id);
  const back = `/prudent/transactions/${id}`;

  return (
    <FormPage>
      <div className="flex flex-col gap-2">
        <Link
          href={back}
          className="-my-2.5 w-fit py-2.5 text-label text-muted-foreground hover:text-foreground"
        >
          {transaction.data?.reference ?? "Transaction"}
        </Link>
        <PageHeader
          title="Edit transaction"
          description="Change the terms until the first report is published. The investee stays the same."
        />
      </div>
      {transaction.isPending ? (
        <TransactionFormSkeleton />
      ) : transaction.isError ? (
        isNotFound(transaction.error) ? (
          <NotFound
            title="Transaction not found"
            description="It does not exist, or it is not one you can see."
            back={{
              href: "/prudent/transactions",
              label: "Back to transactions",
            }}
          />
        ) : (
          <Card>
            <ErrorState
              title="This transaction could not be loaded"
              description="The connection to Prudent Monitoring failed. Check your connection, then try again."
              action={
                <Button
                  variant="secondary"
                  onClick={() => transaction.refetch()}
                >
                  Try again
                </Button>
              }
            />
          </Card>
        )
      ) : transaction.data.termsLocked ? (
        <Card>
          <ErrorState
            title="These terms are fixed"
            description="A monitoring report has been published for this transaction, so its terms can no longer change."
            action={
              <Button variant="secondary" render={<Link href={back} />}>
                Back to the transaction
              </Button>
            }
          />
        </Card>
      ) : (
        <TransactionForm existing={transaction.data} />
      )}
    </FormPage>
  );
}
