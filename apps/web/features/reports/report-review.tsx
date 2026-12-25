"use client";

import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { CoverMeter } from "@prudent/ui/components/cover-meter";
import { ErrorState } from "@prudent/ui/components/error-state";
import { KeyValueList } from "@prudent/ui/components/key-value-list";
import {
  DetailsSkeleton,
  HeaderSkeleton,
} from "@prudent/ui/components/skeleton";
import { TextAreaField } from "@prudent/ui/components/text-field";
import {
  formatDate,
  formatFileSize,
  formatPercent,
  formatTonnes,
} from "@prudent/ui/lib/format";
import { Download, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { apiProblem, isNotFound } from "@/features/api-errors/api-problem";
import { ConfirmDialog } from "@/features/forms/confirm-dialog";
import { NotFound } from "@/features/not-found/not-found";
import { alertSentence } from "@/features/risks/alert-list";
import { coverReading } from "@/features/risks/cover-reading";
import type { Portal } from "@/features/session/portals";
import { ReportStatus } from "./report-status";
import {
  evidenceDownloadPath,
  useAddEvidence,
  usePublishPreview,
  useRemoveEvidence,
  useReport,
  useReportStep,
  type PublishPreview,
  type ReportDetail,
  type ReportVersion,
  type WorkflowStep,
} from "./reports-queries";

const FILE_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

/** One report, as its reader may see it. Shared by all three portals. */
export function ReportReview({
  portal,
  transactionId,
  reportId,
}: {
  portal: Portal;
  transactionId: string;
  reportId: string;
}) {
  const report = useReport(reportId);
  const requested = Number(useSearchParams().get("version"));

  if (report.isPending) {
    return (
      <div
        className="grid gap-6 lg:grid-cols-[minmax(0,720px)_1fr]"
        aria-busy="true"
      >
        <div className="flex flex-col gap-6">
          <HeaderSkeleton />
          <DetailsSkeleton rows={6} />
          <DetailsSkeleton rows={3} />
        </div>
        <DetailsSkeleton rows={2} />
      </div>
    );
  }
  if (report.isError) {
    if (isNotFound(report.error)) {
      return (
        <NotFound
          title="Report not found"
          description="It does not exist, or it is not one you can see."
          back={{
            href: `/${portal}/transactions/${transactionId}?tab=monitoring`,
            label: "Back to the transaction",
          }}
        />
      );
    }
    return (
      <Card>
        <ErrorState
          title="This report could not be loaded"
          description="The connection to Prudent Monitoring failed. Check your connection, then try again."
          action={
            <Button variant="secondary" onClick={() => report.refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const detail = report.data;
  const newest = detail.versions[0];
  if (!newest) return null;
  const shown =
    detail.versions.find((version) => version.version === requested) ?? newest;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link
          href={`/${portal}/transactions/${transactionId}?tab=monitoring`}
          className="-my-2.5 w-fit py-2.5 text-label text-muted-foreground hover:text-foreground"
        >
          {detail.transaction.reference} · {detail.transaction.title}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-page-title">{detail.title}</h1>
          <ReportStatus status={shown.status} />
          {detail.current && <Badge variant="outline">Current</Badge>}
        </div>
        <p className="text-body text-muted-foreground">
          Visited {formatDate(detail.visitedOn)} · Version {shown.version} by{" "}
          {shown.author.name}
          {shown.verifier && `, verified by ${shown.verifier.name}`}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,720px)_1fr]">
        <VersionReading
          detail={detail}
          version={shown}
          canEditEvidence={
            shown.id === newest.id && detail.actions?.edit.allowed === true
          }
        />
        <aside className="flex flex-col gap-6 lg:sticky lg:top-8">
          {detail.actions && (
            <WorkflowCard
              detail={detail}
              newest={newest}
              transactionId={transactionId}
            />
          )}
          <Card>
            <div className="flex flex-col gap-4">
              <h2 className="text-section-title">Version history</h2>
              <ol className="flex flex-col divide-y">
                {detail.versions.map((version) => (
                  <li key={version.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      href={`/${portal}/transactions/${transactionId}/reports/${reportId}?version=${version.version}`}
                      aria-current={
                        version.id === shown.id ? "page" : undefined
                      }
                      className="flex flex-wrap items-center justify-between gap-2 rounded-inner text-body hover:text-brand aria-[current=page]:font-[450]"
                    >
                      <span>
                        Version {version.version}
                        <span className="block text-caption text-muted-foreground">
                          {version.publishedAt
                            ? `Published ${formatDate(version.publishedAt.slice(0, 10))}`
                            : `Started ${formatDate(version.createdAt.slice(0, 10))}`}
                        </span>
                      </span>
                      <ReportStatus status={version.status} />
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function VersionReading({
  detail,
  version,
  canEditEvidence,
}: {
  detail: ReportDetail;
  version: ReportVersion;
  canEditEvidence: boolean;
}) {
  const planned = detail.transaction.plannedVolumeKg;
  const shortfall =
    version.procuredVolumeKg >= planned
      ? 0
      : Math.floor(((planned - version.procuredVolumeKg) * 10_000) / planned);
  return (
    <Card>
      <article className="flex flex-col gap-8">
        {version.returnNote && (
          <section className="flex flex-col gap-1 rounded-inner bg-warning-muted p-4">
            <h2 className="text-label text-warning">Sent back by a verifier</h2>
            <p className="text-body whitespace-pre-line">
              {version.returnNote}
            </p>
          </section>
        )}
        {version.amendmentReason && (
          <section className="flex flex-col gap-1">
            <h2 className="text-label text-muted-foreground">
              Why version {version.version} amends the report
            </h2>
            <p className="text-body whitespace-pre-line">
              {version.amendmentReason}
            </p>
          </section>
        )}
        <section className="flex flex-col gap-3">
          <h2 className="text-section-title">Findings</h2>
          <p className="text-body whitespace-pre-line">{version.findings}</p>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-section-title">Volumes</h2>
          <KeyValueList
            rows={[
              { label: "Planned", value: formatTonnes(planned) },
              {
                label: "Procured to date",
                value: formatTonnes(version.procuredVolumeKg),
              },
              {
                label: "Sold to date",
                value: formatTonnes(version.soldVolumeKg),
              },
              {
                label: "Behind plan",
                value: `${formatPercent(shortfall)}, alert at ${formatPercent(detail.transaction.shortfallThresholdBps)}`,
              },
            ]}
          />
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-section-title">Milestones completed</h2>
          {version.milestones.length === 0 ? (
            <p className="text-body text-muted-foreground">
              This visit found no milestone completed.
            </p>
          ) : (
            <KeyValueList
              rows={version.milestones.map((milestone) => ({
                label: milestone.title,
                value: `Completed ${formatDate(milestone.completedOn)}`,
              }))}
            />
          )}
        </section>
        <EvidenceSection
          reportId={detail.id}
          version={version}
          canEdit={canEditEvidence}
        />
      </article>
    </Card>
  );
}

function EvidenceSection({
  reportId,
  version,
  canEdit,
}: {
  reportId: string;
  version: ReportVersion;
  canEdit: boolean;
}) {
  const add = useAddEvidence(reportId);
  const remove = useRemoveEvidence(reportId);
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    try {
      await add.mutateAsync(file);
    } catch (error) {
      const found = apiProblem(error);
      setProblem(found.fields.file ?? found.message);
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-section-title">Evidence</h2>
        {canEdit && (
          <>
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="sr-only"
              id="evidence-file"
              aria-describedby="evidence-help"
              onChange={(event) => void upload(event.target.files?.[0])}
            />
            <Button
              variant="secondary"
              disabled={add.isPending}
              onClick={() => input.current?.click()}
            >
              <Upload aria-hidden className="size-4" />
              {add.isPending ? "Uploading" : "Add a file"}
            </Button>
          </>
        )}
      </div>
      {canEdit && (
        <p id="evidence-help" className="text-caption text-muted-foreground">
          PDF, JPEG, PNG or WebP, up to 4 MB. The server checks the file itself,
          not its name.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-body text-destructive">
          {problem}
        </p>
      )}
      {version.evidence.length === 0 ? (
        <p className="text-body text-muted-foreground">No files attached.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {version.evidence.map((file) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-inner bg-secondary px-4 py-3"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-body">{file.fileName}</span>
                <span className="text-caption text-muted-foreground">
                  {FILE_TYPES[file.contentType] ?? file.contentType} ·{" "}
                  {formatFileSize(file.sizeBytes)}
                </span>
                <span className="font-mono text-caption break-all text-muted-foreground">
                  SHA-256 {file.sha256}
                </span>
              </span>
              <span className="flex gap-2">
                <Button
                  variant="quiet"
                  render={<a href={evidenceDownloadPath(file.id)} download />}
                  aria-label={`Download ${file.fileName}`}
                >
                  <Download aria-hidden className="size-4" />
                  Download
                </Button>
                {canEdit && (
                  <Button
                    variant="destructive"
                    disabled={remove.isPending}
                    aria-label={`Remove ${file.fileName}`}
                    onClick={() => remove.mutate(file.id)}
                  >
                    <Trash2 aria-hidden className="size-4" />
                    Remove
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WorkflowCard({
  detail,
  newest,
  transactionId,
}: {
  detail: ReportDetail;
  newest: ReportVersion;
  transactionId: string;
}) {
  const actions = detail.actions;
  const step = useReportStep(detail.id);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<"publish" | "sendBack" | "amend" | null>(
    null,
  );
  const preview = usePublishPreview(
    detail.id,
    actions?.preview.allowed === true,
  );
  if (!actions) return null;

  async function run(next: WorkflowStep) {
    setProblem(null);
    try {
      await step.mutateAsync(next);
      setNote("");
      setAsking(null);
    } catch (error) {
      const found = apiProblem(error);
      setProblem(Object.values(found.fields)[0] ?? found.message);
    }
  }

  function ask(dialog: NonNullable<typeof asking>) {
    setProblem(null);
    setAsking(dialog);
  }
  const closeDialog = (open: boolean) => {
    if (!open) setAsking(null);
  };

  const stage = newest.status;
  const pending = step.isPending;
  let body: ReactNode;
  if (stage === "draft") {
    body = (
      <>
        <Action reason={actions.edit.reason}>
          <Button
            variant="secondary"
            disabled={!actions.edit.allowed}
            render={
              actions.edit.allowed ? (
                <Link
                  href={`/prudent/transactions/${transactionId}/reports/${detail.id}/edit`}
                />
              ) : undefined
            }
          >
            Edit draft
          </Button>
        </Action>
        <Action reason={actions.submit.reason}>
          <Button
            disabled={!actions.submit.allowed || pending}
            onClick={() => void run({ kind: "submit" })}
          >
            Submit for verification
          </Button>
        </Action>
      </>
    );
  } else if (stage === "in_review" || stage === "verified") {
    body = (
      <>
        {stage === "in_review" ? (
          <Action reason={actions.verify.reason}>
            <Button
              disabled={!actions.verify.allowed || pending}
              onClick={() => void run({ kind: "verify" })}
            >
              Verify
            </Button>
          </Action>
        ) : (
          <Action reason={actions.publish.reason}>
            <Button
              disabled={!actions.publish.allowed || pending}
              onClick={() => ask("publish")}
            >
              Publish
            </Button>
          </Action>
        )}
        <Action reason={actions.sendBack.reason}>
          <Button
            variant="secondary"
            disabled={!actions.sendBack.allowed || pending}
            onClick={() => ask("sendBack")}
          >
            Send back to the author
          </Button>
        </Action>
      </>
    );
  } else {
    body = (
      <Action reason={actions.amend.reason}>
        <Button
          variant="secondary"
          disabled={!actions.amend.allowed || pending}
          onClick={() => ask("amend")}
        >
          Start an amendment
        </Button>
      </Action>
    );
  }

  return (
    <Card className="max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:shadow-raised">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-section-title">Version {newest.version}</h2>
          <ReportStatus status={stage} />
        </div>
        {body}
        {problem && asking === null && (
          <p role="alert" className="text-body text-destructive">
            {problem}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={asking === "publish"}
        onOpenChange={closeDialog}
        title={`Publish version ${newest.version}`}
        description="Investors and the investee will see this report, and the figures below become the transaction's monitoring figures."
        confirmLabel="Publish"
        pendingLabel="Publishing"
        pending={pending}
        problem={problem}
        onConfirm={() => void run({ kind: "publish" })}
      >
        {preview.data && <PreviewSummary preview={preview.data} />}
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === "sendBack"}
        onOpenChange={closeDialog}
        title="Send back to the author"
        description="The report returns to draft with your note, and the author changes it before submitting again."
        confirmLabel="Send back"
        pendingLabel="Sending"
        pending={pending}
        canConfirm={note.trim() !== ""}
        problem={problem}
        onConfirm={() => void run({ kind: "sendBack", note: note.trim() })}
      >
        <TextAreaField
          label="What needs changing"
          rows={4}
          value={note}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === "amend"}
        onOpenChange={closeDialog}
        title="Start an amendment"
        description="The published version stays as it is until the amendment is published."
        confirmLabel="Start amendment"
        pendingLabel="Starting"
        pending={pending}
        canConfirm={note.trim() !== ""}
        problem={problem}
        onConfirm={() => void run({ kind: "amend", reason: note.trim() })}
      >
        <TextAreaField
          label="Why it needs amending"
          rows={4}
          value={note}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
        />
      </ConfirmDialog>
    </Card>
  );
}

function Action({
  reason,
  children,
}: {
  reason: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 [&_button]:w-full">
      {children}
      {reason && <p className="text-caption text-muted-foreground">{reason}</p>}
    </div>
  );
}

function PreviewSummary({ preview }: { preview: PublishPreview }) {
  const { before, after } = preview;
  const procured = (figures: PublishPreview["before"]["figures"]) =>
    figures.procuredVolumeKg === null
      ? "-"
      : formatTonnes(figures.procuredVolumeKg);
  const behind = (figures: PublishPreview["before"]["figures"]) =>
    figures.shortfallBps === null ? "-" : formatPercent(figures.shortfallBps);
  const changedMilestones = after.milestones.filter((milestone) => {
    const was = before.milestones.find((old) => old.id === milestone.id);
    return was?.state !== milestone.state;
  });
  return (
    <section className="flex flex-col gap-3 border-y py-4">
      <h3 className="text-label text-muted-foreground">If published</h3>
      <KeyValueList
        rows={[
          {
            label: "Procured",
            value: `${procured(before.figures)} to ${procured(after.figures)}`,
          },
          {
            label: "Behind plan",
            value: `${behind(before.figures)} to ${behind(after.figures)}`,
          },
          ...changedMilestones.map((milestone) => ({
            label: milestone.title,
            value:
              milestone.state === "completed"
                ? "Becomes complete"
                : "No longer complete",
          })),
        ]}
      />
      <div className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">
          Stock cover after
        </span>
        <CoverMeter cover={coverReading(after.figures.cover)} />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">
          Open alerts after: {after.alerts.length}
        </span>
        {after.alerts.length > 0 && (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
            {after.alerts.map((alert) => (
              <li key={JSON.stringify(alert.figures)}>
                {alertSentence(alert.figures)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
