"use client";

import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <Sheet title={title} onClose={onCancel}>
      <p className="text-sm leading-relaxed text-[var(--muted)]">{message}</p>
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <Button kind="ghost" onClick={onCancel}>{cancelLabel}</Button>
        <Button
          kind={destructive ? "danger" : "primary"}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  );
}
