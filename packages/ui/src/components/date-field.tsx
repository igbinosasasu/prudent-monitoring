"use client";

import { Popover } from "@base-ui/react/popover";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useState } from "react";
import { DayPicker } from "react-day-picker";
import { formatDate } from "../lib/format";
import { cn } from "../lib/utils";
import { CONTROL, FieldFrame, type FrameProps } from "./text-field";

/** "2026-12-24" as a local date at noon, so no time zone moves the day. */
function toDate(value: string): Date | undefined {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day, 12);
}

function toValue(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function CalendarChevron({
  orientation,
}: {
  orientation?: "left" | "right" | "up" | "down";
}) {
  if (orientation === "left")
    return <ChevronLeft aria-hidden className="size-4" />;
  if (orientation === "right")
    return <ChevronRight aria-hidden className="size-4" />;
  return <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />;
}

const FIRST_YEAR = 2000;
const YEARS_AHEAD = 10;

/**
 * A calendar date chosen from a calendar with month and year lists. The value
 * stays YYYY-MM-DD, as the API expects; days outside min and max are disabled.
 */
export function DateField({
  label,
  help,
  error,
  value,
  onChange,
  min,
  max,
  placeholder = "Choose a date",
  disabled = false,
}: FrameProps & {
  value: string;
  onChange: (value: string) => void;
  /** YYYY-MM-DD, inclusive. */
  min?: string;
  /** YYYY-MM-DD, inclusive. */
  max?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = toDate(value);
  const before = min ? toDate(min) : undefined;
  const after = max ? toDate(max) : undefined;
  const thisYear = new Date().getFullYear();

  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger
            id={control.id}
            disabled={disabled}
            aria-invalid={control["aria-invalid"]}
            aria-describedby={control["aria-describedby"]}
            className={cn(
              CONTROL,
              "flex h-10 items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60 data-popup-open:ring-2 data-popup-open:ring-ring pointer-coarse:h-11",
            )}
          >
            <span className={cn(!value && "text-muted-foreground")}>
              {value ? formatDate(value) : placeholder}
            </span>
            <CalendarDays
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner sideOffset={6} align="start" className="z-[60]">
              <Popover.Popup className="origin-(--transform-origin) rounded-card bg-card p-3 shadow-raised transition-[scale,opacity] duration-100 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
                <DayPicker
                  mode="single"
                  selected={selected}
                  defaultMonth={selected ?? after ?? undefined}
                  onSelect={(date) => {
                    if (!date) return;
                    onChange(toValue(date));
                    setOpen(false);
                  }}
                  captionLayout="dropdown"
                  startMonth={before ?? new Date(FIRST_YEAR, 0)}
                  endMonth={after ?? new Date(thisYear + YEARS_AHEAD, 11)}
                  disabled={[
                    ...(before ? [{ before }] : []),
                    ...(after ? [{ after }] : []),
                  ]}
                  weekStartsOn={1}
                  autoFocus
                  components={{ Chevron: CalendarChevron }}
                  classNames={{
                    root: "relative text-body",
                    months: "flex flex-col",
                    month: "flex flex-col gap-3",
                    nav: "absolute top-0 right-0 flex gap-1",
                    button_previous:
                      "inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40",
                    button_next:
                      "inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40",
                    month_caption: "flex h-9 items-center pr-20",
                    // The native select lies invisibly over its label, so the
                    // phone's own picker opens and the label carries the look.
                    caption_label:
                      "pointer-events-none flex items-center gap-1 text-label",
                    dropdowns: "flex items-center gap-2",
                    dropdown_root:
                      "relative flex h-9 items-center rounded-field border border-input bg-card px-2.5 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    dropdown:
                      "absolute inset-0 cursor-pointer appearance-none opacity-0",
                    month_grid: "border-collapse",
                    weekdays: "flex",
                    weekday:
                      "flex size-10 items-center justify-center text-caption text-muted-foreground",
                    week: "flex",
                    day: "p-0",
                    day_button:
                      "inline-flex size-10 items-center justify-center rounded-full tabular-nums outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none",
                    selected:
                      "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
                    today: "[&>button]:font-medium [&>button]:text-brand",
                    outside: "text-muted-foreground opacity-50",
                    disabled: "text-muted-foreground opacity-40",
                    hidden: "invisible",
                  }}
                />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      )}
    </FieldFrame>
  );
}
