"use client";

import { Button } from "@prudent/ui/components/button";
import { Modal } from "@prudent/ui/components/modal";
import type { ReactNode } from "react";

/**
 * Asks before an action that cannot be taken back. A refusal shows inside and
 * the dialog stays open, so a typed note is not lost.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  pending,
  canConfirm = true,
  problem,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  pending: boolean;
  canConfirm?: boolean;
  problem: string | null;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={pending || !canConfirm} onClick={onConfirm}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {children}
        {problem && (
          <p role="alert" className="text-body text-destructive">
            {problem}
          </p>
        )}
      </div>
    </Modal>
  );
}
