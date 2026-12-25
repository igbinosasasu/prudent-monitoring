"use client";

import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { useId } from "react";
import { cn } from "../lib/utils";
import { CONTROL, FieldFrame, type FrameProps } from "./text-field";

type SelectOption = { value: string; label: string };

/** A labelled choice from a short list, with the same frame as every field. */
export function SelectField({
  label,
  help,
  error,
  placeholder,
  options,
  value,
  onValueChange,
  disabled,
  className,
}: FrameProps & {
  placeholder: string;
  options: readonly SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const listId = useId();
  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <BaseSelect.Root
          items={options}
          value={value === "" ? null : value}
          onValueChange={(next) => onValueChange(next ?? "")}
          disabled={disabled}
        >
          <BaseSelect.Trigger
            id={control.id}
            aria-invalid={control["aria-invalid"]}
            aria-describedby={control["aria-describedby"]}
            className={cn(
              CONTROL,
              "flex h-10 items-center justify-between gap-2 text-left data-disabled:cursor-not-allowed data-disabled:opacity-60 data-popup-open:ring-2 data-popup-open:ring-ring pointer-coarse:h-11",
              className,
            )}
          >
            <BaseSelect.Value
              placeholder={placeholder}
              className="truncate data-placeholder:text-muted-foreground"
            />
            <BaseSelect.Icon className="shrink-0 text-muted-foreground">
              <ChevronsUpDown aria-hidden className="size-4" />
            </BaseSelect.Icon>
          </BaseSelect.Trigger>
          <BaseSelect.Portal>
            <BaseSelect.Positioner
              sideOffset={6}
              alignItemWithTrigger={false}
              className="z-[60] outline-none"
            >
              <BaseSelect.Popup className="max-h-[min(var(--available-height),20rem)] min-w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-field bg-card p-1 shadow-raised transition-[scale,opacity] duration-100 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
                <BaseSelect.List id={listId}>
                  {options.map((option) => (
                    <BaseSelect.Item
                      key={option.value}
                      value={option.value}
                      className="grid min-h-10 cursor-default grid-cols-[1rem_1fr] items-center gap-2 rounded-inner px-2.5 py-2 text-body outline-none select-none data-highlighted:bg-secondary data-selected:text-brand pointer-coarse:min-h-11"
                    >
                      <BaseSelect.ItemIndicator className="col-start-1">
                        <Check aria-hidden className="size-4" />
                      </BaseSelect.ItemIndicator>
                      <BaseSelect.ItemText className="col-start-2">
                        {option.label}
                      </BaseSelect.ItemText>
                    </BaseSelect.Item>
                  ))}
                </BaseSelect.List>
              </BaseSelect.Popup>
            </BaseSelect.Positioner>
          </BaseSelect.Portal>
        </BaseSelect.Root>
      )}
    </FieldFrame>
  );
}
