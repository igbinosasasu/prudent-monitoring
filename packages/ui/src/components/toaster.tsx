"use client";

import { Toast } from "@base-ui/react/toast";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";

/** Adds a toast: `useToast().add({ title, description, type })`. */
export const useToast = Toast.useToastManager;

const TONES = {
  success: { Icon: CircleCheck, className: "text-success" },
  error: { Icon: CircleAlert, className: "text-destructive" },
  info: { Icon: Info, className: "text-brand" },
} as const;

function toneOf(type: string | undefined) {
  return type === "success" || type === "error" ? TONES[type] : TONES.info;
}

// Toasts stack at the bottom right, or the bottom on phones, and are announced
// by Base UI's live region. A frosted surface keeps them readable over any page.
function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => {
    const tone = toneOf(toast.type);
    return (
      <Toast.Root
        key={toast.id}
        toast={toast}
        className="absolute right-0 bottom-0 z-[calc(100-var(--toast-index))] w-full origin-bottom [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-var(--toast-index)*0.75rem))_scale(calc(1-var(--toast-index)*0.05))] rounded-card border bg-card/80 shadow-raised backdrop-blur-xl backdrop-saturate-150 select-none [--gap:0.75rem] [--offset-y:calc(var(--toast-offset-y)*-1+var(--toast-index)*var(--gap)*-1+var(--toast-swipe-movement-y))] [transition:transform_0.4s_cubic-bezier(0.22,1,0.36,1),opacity_0.4s] data-ending-style:opacity-0 data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))] data-limited:opacity-0 data-starting-style:[transform:translateY(150%)] data-ending-style:data-[swipe-direction=down]:[transform:translateY(150%)] data-ending-style:data-[swipe-direction=right]:[transform:translateX(150%)]"
      >
        <Toast.Content className="flex items-start gap-3 p-4 transition-opacity data-behind:opacity-0 data-expanded:opacity-100">
          <tone.Icon
            aria-hidden
            className={cn("mt-0.5 size-5 shrink-0", tone.className)}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Toast.Title className="text-label" />
            <Toast.Description className="text-body whitespace-pre-line text-muted-foreground" />
          </div>
          <Toast.Close
            aria-label="Dismiss"
            className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground pointer-coarse:size-10"
          >
            <X aria-hidden className="size-4" />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}

export function Toaster({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider timeout={6000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[70] w-[calc(100vw-2rem)] sm:right-6 sm:bottom-6 sm:w-96">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
