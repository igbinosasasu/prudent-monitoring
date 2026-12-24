"use client";

import { AppShell, NavItem } from "@prudent/ui/components/app-shell";
import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@prudent/ui/components/card";
import {
  DataTable,
  type DataTableColumn,
} from "@prudent/ui/components/data-table";
import { EmptyState } from "@prudent/ui/components/empty-state";
import { ErrorState } from "@prudent/ui/components/error-state";
import { MoneyFigure } from "@prudent/ui/components/money-figure";
import { PageHeader } from "@prudent/ui/components/page-header";
import { SegmentedControl } from "@prudent/ui/components/segmented-control";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { Stat, StatStrip } from "@prudent/ui/components/stat-strip";
import { ThemeSwitch } from "@prudent/ui/components/theme-switch";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  ReportStatusBadge,
  type ReportStatus,
} from "@/components/report-status-badge";

const sections = [
  { id: "colour", label: "Colour" },
  { id: "type", label: "Type" },
  { id: "figures", label: "Figures" },
  { id: "badges", label: "Badges" },
  { id: "buttons", label: "Buttons" },
  { id: "table", label: "Data table" },
  { id: "states", label: "States" },
] as const;

const swatches = [
  { token: "background", className: "bg-background" },
  { token: "card", className: "bg-card" },
  { token: "foreground", className: "bg-foreground" },
  { token: "muted-foreground", className: "bg-muted-foreground" },
  { token: "secondary", className: "bg-secondary" },
  { token: "thumb", className: "bg-thumb" },
  { token: "border", className: "bg-border" },
  { token: "input", className: "bg-input" },
  { token: "primary", className: "bg-primary" },
  { token: "brand", className: "bg-brand" },
  { token: "brand-muted", className: "bg-brand-muted" },
  { token: "success", className: "bg-success" },
  { token: "success-muted", className: "bg-success-muted" },
  { token: "warning", className: "bg-warning" },
  { token: "warning-muted", className: "bg-warning-muted" },
  { token: "destructive", className: "bg-destructive" },
  { token: "destructive-muted", className: "bg-destructive-muted" },
] as const;

const typeScale = [
  {
    role: "Headline figure",
    className: "text-headline-compact sm:text-headline",
    spec: "44 / 48, 34 / 40 on phones, 400",
  },
  { role: "Figure", className: "text-figure", spec: "28 / 34, 400" },
  { role: "Page title", className: "text-page-title", spec: "26 / 32, 450" },
  {
    role: "Section title",
    className: "text-section-title",
    spec: "17 / 24, 450",
  },
  { role: "Body and table", className: "text-body", spec: "14 / 20, 400" },
  {
    role: "Label",
    className: "text-label text-muted-foreground",
    spec: "13 / 18, 450, muted",
  },
  {
    role: "Caption",
    className: "text-caption text-muted-foreground",
    spec: "12 / 16, 400, muted",
  },
] as const;

type Transaction = {
  reference: string;
  investee: string;
  commodity: string;
  outstandingKobo: number;
  reportStatus: ReportStatus;
  needsAttention: boolean;
};

const transactions: readonly Transaction[] = [
  {
    reference: "TX-0001",
    investee: "Alpha Commodities",
    commodity: "Sesame",
    outstandingKobo: 8_000_000_000,
    reportStatus: "published",
    needsAttention: true,
  },
  {
    reference: "TX-0002",
    investee: "Horizon Trading",
    commodity: "Soybeans",
    outstandingKobo: 5_000_000_000,
    reportStatus: "in_review",
    needsAttention: false,
  },
  {
    reference: "TX-0003",
    investee: "Meridian Minerals",
    commodity: "Lithium",
    outstandingKobo: 4_760_000_000,
    reportStatus: "verified",
    needsAttention: false,
  },
  {
    reference: "TX-0004",
    investee: "Delta Grains",
    commodity: "Sesame",
    outstandingKobo: 95_000_000,
    reportStatus: "draft",
    needsAttention: false,
  },
  {
    reference: "TX-0005",
    investee: "Coastal Agro",
    commodity: "Soybeans",
    outstandingKobo: 0,
    reportStatus: "superseded",
    needsAttention: false,
  },
];

const columns: readonly DataTableColumn<Transaction>[] = [
  {
    key: "investee",
    header: "Investee",
    onPhone: "title",
    cell: (row) => row.investee,
  },
  {
    key: "reference",
    header: "Reference",
    onPhone: "detail",
    cell: (row) => row.reference,
  },
  {
    key: "commodity",
    header: "Commodity",
    onPhone: "detail",
    cell: (row) => row.commodity,
  },
  {
    key: "report",
    header: "Latest report",
    onPhone: "detail",
    cell: (row) => <ReportStatusBadge status={row.reportStatus} />,
  },
  {
    key: "outstanding",
    header: "Outstanding",
    align: "end",
    onPhone: "figure",
    cell: (row) => <MoneyFigure kobo={row.outstandingKobo} style="detail" />,
  },
];

const filters = [
  { value: "all", label: "All" },
  { value: "attention", label: "Needs attention" },
] as const;

type Filter = (typeof filters)[number]["value"];

export function DesignPreview() {
  const [currentSection, setCurrentSection] = useState<string>(sections[0].id);
  const [filter, setFilter] = useState<Filter>("all");

  const visibleTransactions =
    filter === "all"
      ? transactions
      : transactions.filter((transaction) => transaction.needsAttention);

  return (
    <AppShell
      productName="Prudent"
      navigation={sections.map((section) => (
        <NavItem
          key={section.id}
          href={`#${section.id}`}
          current={currentSection === section.id}
          onClick={() => setCurrentSection(section.id)}
        >
          {section.label}
        </NavItem>
      ))}
      footer={<ThemeSwitch />}
    >
      <div className="flex flex-col gap-12">
        <PageHeader
          title="Design system"
          description="Every shared piece, in both themes, with fictional data."
          action={<Button>Record repayment</Button>}
        />

        <Section
          id="colour"
          title="Colour"
          description="Semantic tokens. Components never use raw colours."
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {swatches.map((swatch) => (
              <div key={swatch.token} className="flex flex-col gap-2">
                <div
                  className={`h-14 rounded-inner border ${swatch.className}`}
                />
                <span className="text-caption text-muted-foreground">
                  {swatch.token}
                </span>
              </div>
            ))}
          </div>
        </Section>

        <Section
          id="type"
          title="Type"
          description="Geologica with tabular figures. The naira sign comes from latin-ext."
        >
          <Card>
            <dl className="flex flex-col divide-y">
              {typeScale.map((entry) => (
                <div
                  key={entry.role}
                  className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between"
                >
                  <dt className={entry.className}>{entry.role} ₦130,000,000</dt>
                  <dd className="text-caption text-muted-foreground">
                    {entry.spec}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </Section>

        <Section
          id="figures"
          title="Figures"
          description="The answer first, then the figures that support it."
        >
          <div className="flex flex-col gap-2">
            <p className="text-headline-compact sm:text-headline">
              <MoneyFigure kobo={13_000_000_000} style="summary" /> outstanding
            </p>
            <p className="text-body text-muted-foreground">
              Across 2 transactions. 1 needs attention.
            </p>
          </div>
          <StatStrip>
            <Stat
              label="Deployed capital"
              figure={<MoneyFigure kobo={15_000_000_000} style="summary" />}
              context="Across 2 transactions"
            />
            <Stat
              label="Repaid"
              figure={<MoneyFigure kobo={2_000_000_000} style="summary" />}
              context="Principal only"
            />
            <Stat
              label="Outstanding"
              figure={
                <MoneyFigure kobo={13_000_000_000} style="summary" traceable />
              }
              context="Dotted: opens its records"
            />
            <Stat
              label="Smallest position"
              figure={<MoneyFigure kobo={4_760_000_000} style="summary" />}
              context="One decimal at most"
            />
          </StatStrip>
        </Section>

        <Section
          id="badges"
          title="Badges"
          description="Tinted pills, always a word."
        >
          <Card>
            <div className="flex flex-wrap gap-2">
              <Badge variant="neutral">Neutral</Badge>
              <Badge variant="success">Healthy</Badge>
              <Badge variant="warning">Needs attention</Badge>
              <Badge variant="destructive">Breach</Badge>
              <Badge variant="info">Information</Badge>
              <Badge variant="outline">Outline</Badge>
            </div>
            <div className="flex flex-wrap gap-2 border-t pt-4">
              {(
                [
                  "draft",
                  "in_review",
                  "verified",
                  "published",
                  "superseded",
                ] as const
              ).map((status) => (
                <ReportStatusBadge key={status} status={status} />
              ))}
            </div>
          </Card>
        </Section>

        <Section
          id="buttons"
          title="Buttons and controls"
          description="One primary button per view."
        >
          <Card>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary">Export</Button>
              <Button variant="quiet">Cancel</Button>
              <Button variant="destructive">Reverse repayment</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <Button disabled>Publish</Button>
              <p className="text-caption text-muted-foreground">
                Only Prudent can publish a verified report.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t pt-4">
              <ThemeSwitch />
            </div>
          </Card>
        </Section>

        <Section
          id="table"
          title="Data table"
          description="Rows open their transaction. On phones each row becomes a two-line item."
        >
          <SegmentedControl
            label="Filter the table"
            options={filters}
            value={filter}
            onValueChange={setFilter}
          />
          <DataTable
            caption="Transactions"
            columns={columns}
            rows={visibleTransactions}
            getRowKey={(row) => row.reference}
            getRowLink={(row) => (
              <Link href={`/design?transaction=${row.reference}`} />
            )}
          />
          <p className="text-caption text-muted-foreground">
            Each row is a link, so it opens in a new tab with a middle click.
          </p>
        </Section>

        <Section
          id="states"
          title="Loading, empty and error"
          description="Skeletons match the content. Empty and error states say what to do next."
        >
          <div className="grid gap-4 lg:grid-cols-3">
            <Card aria-busy>
              <CardHeader>
                <CardTitle>Loading</CardTitle>
              </CardHeader>
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-4"
                >
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Empty</CardTitle>
              </CardHeader>
              <EmptyState
                title="No repayments yet"
                description="Repayments appear here once Prudent records one against this investment."
                action={<Button variant="secondary">Record repayment</Button>}
              />
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Error</CardTitle>
                <CardDescription>
                  Says what happened and what to do.
                </CardDescription>
              </CardHeader>
              <ErrorState
                title="Prices could not be loaded"
                description="The price source did not answer. The last known price is still shown with its age. Try again in a few minutes."
                action={<Button variant="secondary">Try again</Button>}
              />
            </Card>
          </div>
        </Section>
      </div>
    </AppShell>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-20 flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="text-section-title">
          {title}
        </h2>
        <p className="text-body text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}
