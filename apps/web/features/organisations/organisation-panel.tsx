"use client";

import { Button } from "@prudent/ui/components/button";
import { SidePanel } from "@prudent/ui/components/side-panel";
import { TextField } from "@prudent/ui/components/text-field";
import { useState, type FormEvent } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { useFocusFirstError } from "@/features/forms/use-focus-first-error";
import {
  useSaveOrganisation,
  type Organisation,
  type OrganisationKind,
} from "./organisations-queries";

type Details = {
  name: string;
  sector: string;
  location: string;
  contactName: string;
  contactEmail: string;
};

const EMPTY: Details = {
  name: "",
  sector: "",
  location: "",
  contactName: "",
  contactEmail: "",
};

const FIELDS: readonly {
  key: keyof Details;
  label: string;
  type?: string;
  autoComplete?: string;
}[] = [
  { key: "name", label: "Name", autoComplete: "organization" },
  { key: "sector", label: "Sector" },
  { key: "location", label: "Location" },
  { key: "contactName", label: "Contact name", autoComplete: "name" },
  {
    key: "contactEmail",
    label: "Contact email",
    type: "email",
    autoComplete: "email",
  },
];

export function OrganisationPanel({
  kind,
  editing,
  open,
  onOpenChange,
}: {
  kind: OrganisationKind;
  /** The organisation being changed, or null to add one. */
  editing: Organisation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveOrganisation(kind);
  const [details, setDetails] = useState<Details>(editing ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const form = useFocusFirstError<HTMLFormElement>(
    Object.keys(errors).length,
    attempt,
  );
  const noun = kind === "investee" ? "investee" : "investor";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing: Record<string, string> = {};
    for (const field of FIELDS) {
      if (details[field.key].trim() === "") {
        missing[field.key] = "This is required.";
      }
    }
    setAttempt((count) => count + 1);
    setErrors(missing);
    setMessage(null);
    if (Object.keys(missing).length > 0) return;
    try {
      await save.mutateAsync({
        id: editing?.id ?? null,
        details: {
          name: details.name.trim(),
          sector: details.sector.trim(),
          location: details.location.trim(),
          contactName: details.contactName.trim(),
          contactEmail: details.contactEmail.trim(),
        },
      });
      onOpenChange(false);
    } catch (error) {
      const problem = apiProblem(error);
      setErrors(problem.fields);
      setMessage(problem.message);
    }
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${editing.name}` : `Add an ${noun}`}
      description={
        editing
          ? undefined
          : `A new ${noun} has no sign-in account yet. Prudent creates accounts separately.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="organisation-form"
            disabled={save.isPending}
          >
            {save.isPending
              ? "Saving"
              : editing
                ? "Save changes"
                : `Add ${noun}`}
          </Button>
        </>
      }
    >
      <form
        id="organisation-form"
        ref={form}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-5 pb-4"
      >
        {message && (
          <p role="alert" className="text-body text-destructive">
            {message}
          </p>
        )}
        {FIELDS.map((field) => (
          <TextField
            key={field.key}
            label={field.label}
            type={field.type ?? "text"}
            autoComplete={field.autoComplete}
            value={details[field.key]}
            error={errors[field.key]}
            onChange={(event) =>
              setDetails({ ...details, [field.key]: event.target.value })
            }
          />
        ))}
      </form>
    </SidePanel>
  );
}
