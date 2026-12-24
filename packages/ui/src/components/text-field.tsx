"use client";

import { useId, type ComponentProps } from "react";
import { cn } from "../lib/utils";

type TextFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  help?: string;
  error?: string;
};

// Label above, help below, error below in words. The error is tied to the
// input so a screen reader announces it with the field.
export function TextField({
  label,
  help,
  error,
  className,
  ...props
}: TextFieldProps) {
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
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "h-10 rounded-field border border-input bg-card px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive pointer-coarse:h-11",
          className,
        )}
        {...props}
      />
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
