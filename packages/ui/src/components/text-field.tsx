"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "../lib/utils";

type FrameProps = {
  label: string;
  help?: string;
  error?: string;
};

type ControlProps = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  className: string;
};

const CONTROL =
  "w-full rounded-field border border-input bg-card px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

// Label above, help below, error below in words. The error is tied to the
// control so a screen reader announces it with the field.
function FieldFrame({
  label,
  help,
  error,
  children,
}: FrameProps & { children: (control: ControlProps) => ReactNode }) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy =
    [help && helpId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        className: CONTROL,
      })}
      {help && (
        <p id={helpId} className="text-caption text-muted-foreground">
          {help}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  help,
  error,
  className,
  ...props
}: FrameProps & Omit<ComponentProps<"input">, "id">) {
  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <input
          {...control}
          className={cn(
            control.className,
            "h-10 pointer-coarse:h-11",
            className,
          )}
          {...props}
        />
      )}
    </FieldFrame>
  );
}

export function TextAreaField({
  label,
  help,
  error,
  className,
  ...props
}: FrameProps & Omit<ComponentProps<"textarea">, "id">) {
  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <textarea
          rows={4}
          {...control}
          className={cn(control.className, "min-h-24 py-2.5", className)}
          {...props}
        />
      )}
    </FieldFrame>
  );
}

export function SelectField({
  label,
  help,
  error,
  placeholder,
  options,
  className,
  ...props
}: FrameProps &
  Omit<ComponentProps<"select">, "id" | "children"> & {
    placeholder: string;
    options: readonly { value: string; label: string }[];
  }) {
  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <select
          {...control}
          className={cn(
            control.className,
            "h-10 pointer-coarse:h-11",
            className,
          )}
          {...props}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldFrame>
  );
}
