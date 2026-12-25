"use client";

import { Button } from "@prudent/ui/components/button";
import { SelectField } from "@prudent/ui/components/select";
import { TextAreaField, TextField } from "@prudent/ui/components/text-field";
import { formatDate } from "@prudent/ui/lib/format";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FormPanel, useFormState } from "@/features/forms/form-panel";
import { useTransactionReports } from "@/features/reports/reports-queries";
import { useCurrentUser } from "@/features/session/current-user";
import {
  useCloseRisk,
  useRaiseRisk,
  type Alert,
  type RaiseRiskInput,
} from "./risks-queries";

const SEVERITIES = [
  { value: "warning", label: "Warning" },
  { value: "critical", label: "Critical" },
] as const;

function isSeverity(value: string): value is RaiseRiskInput["severity"] {
  return value === "warning" || value === "critical";
}

/**
 * "Raise a risk" for a verifier. An analyst sees it disabled with the reason,
 * so the person who writes a report is never the one who confirms a finding.
 */
export function RaiseRisk({
  transactionId,
  completed,
}: {
  transactionId: string;
  completed: boolean;
}) {
  const user = useCurrentUser();
  const [open, setOpen] = useState(false);
  const reason = completed
    ? "This transaction is completed, so it takes no new risks."
    : user.role !== "prudent_verifier"
      ? "Only a verifier can raise a risk, so a finding is never confirmed by the person who wrote the report."
      : null;
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button
        variant="secondary"
        disabled={reason !== null}
        onClick={() => setOpen(true)}
        aria-describedby={reason ? "raise-risk-reason" : undefined}
      >
        <Plus aria-hidden className="size-4" />
        Raise a risk
      </Button>
      {reason && (
        <p
          id="raise-risk-reason"
          className="max-w-xs text-caption text-muted-foreground sm:text-right"
        >
          {reason}
        </p>
      )}
      {reason === null && (
        <RaiseRiskPanel
          transactionId={transactionId}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </div>
  );
}

function RaiseRiskPanel({
  transactionId,
  open,
  onOpenChange,
}: {
  transactionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const raise = useRaiseRisk(transactionId);
  const reports = useTransactionReports(transactionId);
  const published = (reports.data ?? []).filter(
    (report) => report.latest.status === "published",
  );
  const [title, setTitle] = useState("");
  const [finding, setFinding] = useState("");
  const [severity, setSeverity] = useState("");
  const [reportId, setReportId] = useState("");
  const [formRef, form] = useFormState();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (title.trim() === "") found.title = "Name the risk in a few words.";
    if (finding.trim() === "") found.finding = "Say what was found.";
    if (!isSeverity(severity)) found.severity = "Choose how serious it is.";
    if (reportId === "") {
      found.reportId = "Choose the published report it comes from.";
    }
    if (!form.check(found) || !isSeverity(severity)) return;
    await form.send(async () => {
      await raise.mutateAsync({
        title: title.trim(),
        finding: finding.trim(),
        severity,
        reportId,
      });
      setTitle("");
      setFinding("");
      setSeverity("");
      setReportId("");
      onOpenChange(false);
    });
  }

  return (
    <FormPanel
      id="raise-risk-form"
      title="Raise a risk"
      description="For something a rule cannot see. The investors and investee can read it, marked as raised by Prudent, and it stays open until a verifier closes it with a note."
      submitLabel="Raise risk"
      pending={raise.isPending}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(event) => void handleSubmit(event)}
      form={form}
      formRef={formRef}
    >
      <TextField
        label="Title"
        maxLength={160}
        value={title}
        error={form.errors.title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <TextAreaField
        label="What was found"
        rows={4}
        maxLength={4000}
        value={finding}
        error={form.errors.finding}
        onChange={(event) => setFinding(event.target.value)}
      />
      <SelectField
        label="Severity"
        placeholder="Choose how serious"
        options={SEVERITIES}
        value={severity}
        error={form.errors.severity}
        onValueChange={setSeverity}
      />
      <SelectField
        label="From the published report"
        help={
          published.length === 0
            ? "No report on this transaction has been published yet. A risk is raised from what a published report shows."
            : undefined
        }
        placeholder="Choose a report"
        options={published.map((report) => ({
          value: report.id,
          label: `${report.title}, ${formatDate(report.visitedOn)}`,
        }))}
        value={reportId}
        error={form.errors.reportId}
        onValueChange={setReportId}
        disabled={published.length === 0}
      />
    </FormPanel>
  );
}

/** A verifier closes a risk raised by Prudent, saying why. */
export function CloseRisk({ alert }: { alert: Alert }) {
  const user = useCurrentUser();
  const [open, setOpen] = useState(false);
  const close = useCloseRisk(alert.id);
  const [note, setNote] = useState("");
  const [formRef, form] = useFormState();
  if (user.role !== "prudent_verifier") return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (note.trim() === "") found.note = "Say why the risk is closed.";
    if (!form.check(found)) return;
    await form.send(async () => {
      await close.mutateAsync(note.trim());
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        variant="secondary"
        className="w-fit"
        onClick={() => setOpen(true)}
      >
        Close risk
      </Button>
      <FormPanel
        id={`close-risk-${alert.id}`}
        title="Close this risk"
        description="The note is shown to the investors and investee beside the risk, and the closing is recorded in the activity trail."
        submitLabel="Close risk"
        pending={close.isPending}
        open={open}
        onOpenChange={setOpen}
        onSubmit={(event) => void handleSubmit(event)}
        form={form}
        formRef={formRef}
      >
        <TextAreaField
          label="Why it is closed"
          rows={4}
          maxLength={2000}
          value={note}
          error={form.errors.note}
          onChange={(event) => setNote(event.target.value)}
        />
      </FormPanel>
    </>
  );
}
