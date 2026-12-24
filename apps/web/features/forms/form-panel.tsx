"use client";

import { Button } from "@prudent/ui/components/button";
import { SidePanel } from "@prudent/ui/components/side-panel";
import { useState, type FormEvent, type ReactNode } from "react";
import { apiProblem } from "@/features/api-errors/api-problem";
import { useFocusFirstError } from "./use-focus-first-error";

/** Field errors, the general message and focus on the first error. */
export function useFormState() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ref = useFocusFirstError<HTMLFormElement>(
    Object.keys(errors).length,
    attempt,
  );
  const helpers = {
    errors,
    message,
    check(found: Record<string, string>): boolean {
      setAttempt((count) => count + 1);
      setErrors(found);
      setMessage(null);
      return Object.keys(found).length === 0;
    },
    async send(action: () => Promise<void>): Promise<void> {
      try {
        await action();
      } catch (error) {
        const problem = apiProblem(error);
        setErrors(problem.fields);
        setMessage(problem.message);
      }
    },
  };
  // Apart, because a ref may not be read while rendering and the rest is.
  return [ref, helpers] as const;
}

export function FormPanel({
  id,
  title,
  description,
  submitLabel,
  pending,
  open,
  onOpenChange,
  onSubmit,
  form,
  formRef,
  children,
}: {
  id: string;
  title: string;
  description: string;
  submitLabel: string;
  pending: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  form: ReturnType<typeof useFormState>[1];
  formRef: ReturnType<typeof useFormState>[0];
  children: ReactNode;
}) {
  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={id} disabled={pending}>
            {pending ? "Saving" : submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={id}
        ref={formRef}
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-5 pb-4"
      >
        {form.message && (
          <p role="alert" className="text-body text-destructive">
            {form.message}
          </p>
        )}
        {children}
      </form>
    </SidePanel>
  );
}
