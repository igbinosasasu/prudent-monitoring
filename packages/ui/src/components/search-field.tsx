"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown, LoaderCircle, X } from "lucide-react";
import { cn } from "../lib/utils";
import { CONTROL, FieldFrame, type FrameProps } from "./text-field";

type Identified = { id: string };

/**
 * A labelled field that searches as you type, for lists too long to scroll.
 * The caller fetches: it passes the text typed and gets back one page of
 * results and how many match in all.
 */
export function SearchField<Item extends Identified>({
  label,
  help,
  error,
  placeholder,
  value,
  onValueChange,
  text,
  onTextChange,
  results,
  total,
  searching,
  itemLabel,
  itemDetail,
  unavailable,
  disabled,
}: FrameProps & {
  placeholder: string;
  value: Item | null;
  onValueChange: (value: Item | null) => void;
  text: string;
  onTextChange: (text: string) => void;
  results: readonly Item[];
  total: number;
  searching: boolean;
  itemLabel: (item: Item) => string;
  /** A second line that tells two similar names apart. */
  itemDetail: (item: Item) => string;
  /** Why an item cannot be chosen here, or null when it can. */
  unavailable?: (item: Item) => string | null;
  disabled?: boolean;
}) {
  // The chosen item stays in the list, so its label survives a new search.
  const items =
    value && !results.some((item) => item.id === value.id)
      ? [...results, value]
      : [...results];
  const more = total - results.length;

  return (
    <FieldFrame label={label} help={help} error={error}>
      {(control) => (
        <Combobox.Root
          items={items}
          value={value}
          onValueChange={(next) => onValueChange(next)}
          inputValue={text}
          onInputValueChange={(next) => onTextChange(next)}
          itemToStringLabel={itemLabel}
          isItemEqualToValue={(item, chosen) => item.id === chosen.id}
          filter={null}
          disabled={disabled}
        >
          <Combobox.InputGroup className="relative">
            <Combobox.Input
              id={control.id}
              aria-invalid={control["aria-invalid"]}
              aria-describedby={control["aria-describedby"]}
              placeholder={placeholder}
              className={cn(
                CONTROL,
                "h-10 pr-20 data-disabled:cursor-not-allowed data-disabled:opacity-60 pointer-coarse:h-11",
              )}
            />
            <div className="absolute inset-y-0 right-1 flex items-center text-muted-foreground">
              {searching && (
                <LoaderCircle
                  aria-hidden
                  className="mr-1 size-4 animate-spin motion-reduce:animate-none"
                />
              )}
              <Combobox.Clear
                aria-label={`Clear ${label}`}
                className="inline-flex size-8 items-center justify-center rounded-full hover:bg-secondary hover:text-foreground"
              >
                <X aria-hidden className="size-4" />
              </Combobox.Clear>
              <Combobox.Trigger
                aria-label={`Show ${label} choices`}
                className="inline-flex size-8 items-center justify-center rounded-full hover:bg-secondary hover:text-foreground"
              >
                <ChevronsUpDown aria-hidden className="size-4" />
              </Combobox.Trigger>
            </div>
          </Combobox.InputGroup>
          <Combobox.Portal>
            <Combobox.Positioner sideOffset={6} className="z-[60] outline-none">
              <Combobox.Popup
                aria-busy={searching || undefined}
                className="w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) rounded-field bg-card p-1 shadow-raised transition-[scale,opacity] duration-100 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
              >
                <div className="max-h-[min(var(--available-height),20rem)] overflow-y-auto overscroll-contain">
                  <Combobox.Empty>
                    {!searching && (
                      <p className="px-2.5 py-2 text-body text-muted-foreground">
                        No match
                      </p>
                    )}
                  </Combobox.Empty>
                  <Combobox.List>
                    {(item: Item) => {
                      const reason = unavailable?.(item) ?? null;
                      return (
                        <Combobox.Item
                          key={item.id}
                          value={item}
                          disabled={reason !== null}
                          className="grid min-h-10 cursor-default grid-cols-[1rem_1fr] items-start gap-2 rounded-inner px-2.5 py-2 outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-secondary data-selected:text-brand pointer-coarse:min-h-11"
                        >
                          <Combobox.ItemIndicator className="col-start-1 mt-0.5">
                            <Check aria-hidden className="size-4" />
                          </Combobox.ItemIndicator>
                          <span className="col-start-2 flex min-w-0 flex-col">
                            <span className="truncate text-body">
                              {itemLabel(item)}
                            </span>
                            <span className="truncate text-caption text-muted-foreground">
                              {reason ?? itemDetail(item)}
                            </span>
                          </span>
                        </Combobox.Item>
                      );
                    }}
                  </Combobox.List>
                </div>
                {more > 0 && (
                  <p className="border-t px-2.5 pt-2 pb-1.5 text-caption text-muted-foreground">
                    Showing {results.length} of {total}. Type more to narrow.
                  </p>
                )}
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
    </FieldFrame>
  );
}
