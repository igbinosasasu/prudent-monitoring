"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

type ModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** The actions, kept in reach below the content. */
  footer: ReactNode;
  /** Wide gives a picture room to be read. */
  size?: "default" | "wide";
};

// Centred on wider screens and a bottom sheet on phones, from one component.
// Focus moves in and returns to the control that opened it; Escape, the close
// button and the scrim close it. The content stays mounted while open, so
// typed values survive a refused submit.
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "default",
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim backdrop-blur-sm transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <Dialog.Popup
            className={`${size === "wide" ? "sm:max-w-3xl" : "sm:max-w-lg"} flex max-h-[92dvh] w-full flex-col rounded-t-card bg-card shadow-raised transition-[translate,opacity,scale] duration-200 ease-out outline-none data-ending-style:translate-y-full data-starting-style:translate-y-full sm:max-h-[85dvh] sm:rounded-card sm:data-ending-style:translate-y-0 sm:data-ending-style:scale-95 sm:data-ending-style:opacity-0 sm:data-starting-style:translate-y-0 sm:data-starting-style:scale-95 sm:data-starting-style:opacity-0`}
          >
            <span
              aria-hidden
              className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden"
            />
            <header className="flex shrink-0 items-start justify-between gap-4 px-5 pt-4 pb-3 sm:px-6 sm:pt-6">
              <div className="flex flex-col gap-1">
                <Dialog.Title className="text-section-title">
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description className="text-body text-muted-foreground">
                    {description}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.Close
                aria-label="Close"
                className="-mt-1 -mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground pointer-coarse:size-11"
              >
                <X aria-hidden className="size-5" />
              </Dialog.Close>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-2 sm:px-6">
              {children}
            </div>
            <footer className="flex shrink-0 flex-col-reverse gap-2 border-t px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
              {footer}
            </footer>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
