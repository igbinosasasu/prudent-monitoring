"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { DataTable } from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { PageHeader } from "@prudent/ui/components/page-header";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { Plus } from "lucide-react";
import { useState } from "react";
import { OrganisationPanel } from "./organisation-panel";
import {
  useOrganisations,
  type Organisation,
  type OrganisationKind,
} from "./organisations-queries";

const COPY: Record<
  OrganisationKind,
  { title: string; description: string; noun: string }
> = {
  investee: {
    title: "Investees",
    description:
      "Businesses that receive financing. A new investee has no sign-in account until Prudent creates one.",
    noun: "investee",
  },
  investor: {
    title: "Investors",
    description:
      "Organisations that finance transactions. A new investor has no sign-in account until Prudent creates one.",
    noun: "investor",
  },
};

export function OrganisationsPage({ kind }: { kind: OrganisationKind }) {
  const organisations = useOrganisations(kind);
  const [panel, setPanel] = useState<{
    open: boolean;
    editing: Organisation | null;
    /** A new key per opening, so the form starts from the row it shows. */
    key: number;
  }>({ open: false, editing: null, key: 0 });
  const copy = COPY[kind];

  function openPanel(editing: Organisation | null) {
    setPanel((current) => ({ open: true, editing, key: current.key + 1 }));
  }

  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title={copy.title}
        description={copy.description}
        action={
          <Button onClick={() => openPanel(null)}>
            <Plus aria-hidden className="size-4" />
            Add {copy.noun}
          </Button>
        }
      />

      {organisations.isPending ? (
        <Card>
          <div className="flex flex-col gap-4" aria-busy="true">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-8 w-full rounded-inner" />
            ))}
          </div>
        </Card>
      ) : organisations.isError ? (
        <Card>
          <ErrorState
            title={`${copy.title} could not be loaded`}
            description="The connection to Prudent failed. Check your connection, then try again."
            action={
              <Button
                variant="secondary"
                onClick={() => organisations.refetch()}
              >
                Try again
              </Button>
            }
          />
        </Card>
      ) : organisations.data.length === 0 ? (
        <Card>
          <EmptyState
            title={`No ${copy.title.toLowerCase()} yet`}
            description={`${copy.title} you add appear here, ready to use in a transaction.`}
            action={
              <Button variant="secondary" onClick={() => openPanel(null)}>
                Add {copy.noun}
              </Button>
            }
          />
        </Card>
      ) : (
        <DataTable
          caption={copy.title}
          rows={organisations.data}
          getRowKey={(row) => row.id}
          columns={[
            {
              key: "name",
              header: "Name",
              onPhone: "title",
              cell: (row) => (
                <button
                  type="button"
                  onClick={() => openPanel(row)}
                  className="text-left outline-none after:absolute after:inset-0 hover:underline focus-visible:underline"
                >
                  {row.name}
                </button>
              ),
            },
            {
              key: "sector",
              header: "Sector",
              onPhone: "detail",
              cell: (row) => row.sector,
            },
            {
              key: "location",
              header: "Location",
              onPhone: "detail",
              cell: (row) => row.location,
            },
            {
              key: "contact",
              header: "Contact",
              onPhone: "detail",
              cell: (row) => (
                <span className="flex flex-col">
                  <span>{row.contactName}</span>
                  <span className="text-caption text-muted-foreground">
                    {row.contactEmail}
                  </span>
                </span>
              ),
            },
          ]}
        />
      )}

      <OrganisationPanel
        key={panel.key}
        kind={kind}
        editing={panel.editing}
        open={panel.open}
        onOpenChange={(open) => setPanel((current) => ({ ...current, open }))}
      />
    </div>
  );
}
