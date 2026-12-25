"use client";

import { useLayoutEffect, useRef, type ChangeEvent } from "react";
import { formatAmountInput } from "../lib/amount-input";
import { cn } from "../lib/utils";
import { FieldFrame, type FrameProps } from "./text-field";

const UNITS = {
  naira: { symbol: "₦", side: "start", places: 2 },
  tonnes: { symbol: "t", side: "end", places: 3 },
  percent: { symbol: "%", side: "end", places: 2 },
} as const;

/**
 * One field for every typed amount: a fixed unit, commas added as you type
 * with the caret held in place, and an optional line under it, such as the
 * amount in words. The text it gives back is what the domain parsers read.
 */
export function AmountField({
  label,
  help,
  error,
  unit,
  value,
  onValueChange,
  reading,
  placeholder,
  disabled,
}: FrameProps & {
  unit: keyof typeof UNITS;
  value: string;
  onValueChange: (text: string) => void;
  /** Shown under the field while there is a value, such as "₦5 million". */
  reading?: string | null;
  placeholder?: string;
  disabled?: boolean;
}) {
  const { symbol, side, places } = UNITS[unit];
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // React rewrites the value after the change, which would move the caret to
  // the end; put it back where formatting left it.
  useLayoutEffect(() => {
    if (caret.current !== null && input.current === document.activeElement) {
      input.current?.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  }, [value]);

  function change(event: ChangeEvent<HTMLInputElement>) {
    const next = formatAmountInput(
      event.target.value,
      event.target.selectionStart ?? event.target.value.length,
      places,
    );
    caret.current = next.caret;
    onValueChange(next.text);
  }

  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <div className="flex flex-col gap-1">
          <div
            className={cn(
              control.className,
              "flex h-10 items-center gap-2 focus-within:ring-2 focus-within:ring-ring has-[input:disabled]:cursor-not-allowed has-[input:disabled]:opacity-60 pointer-coarse:h-11",
              error && "border-destructive",
            )}
          >
            {side === "start" && (
              <span aria-hidden className="text-muted-foreground">
                {symbol}
              </span>
            )}
            <input
              ref={input}
              id={control.id}
              aria-invalid={control["aria-invalid"]}
              aria-describedby={control["aria-describedby"]}
              inputMode="decimal"
              autoComplete="off"
              value={value}
              onChange={change}
              placeholder={placeholder}
              disabled={disabled}
              className="h-full min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            />
            {side === "end" && (
              <span aria-hidden className="text-muted-foreground">
                {symbol}
              </span>
            )}
          </div>
          {reading && value && (
            <p
              aria-live="polite"
              className="text-caption text-muted-foreground"
            >
              {reading}
            </p>
          )}
        </div>
      )}
    </FieldFrame>
  );
}
