import type { ReactNode, RefObject } from "react";

import { Button } from "../primitives/button";
import { Dialog, DialogContent } from "./dialog";

type ConfirmTone = "default" | "destructive";

type ConfirmDialogProps = {
  cancelLabel?: string;
  children?: ReactNode;
  confirmDisabled?: boolean;
  confirmLabel: string;
  confirmPendingLabel?: string;
  description?: ReactNode;
  details?: ReactNode;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocusTo?: RefObject<HTMLElement | null>;
  title: string;
  tone?: ConfirmTone;
};

const CONFIRM_VARIANT = {
  default: "primary",
  destructive: "destructive",
} as const satisfies Record<ConfirmTone, string>;

export function ConfirmDialog({
  cancelLabel = "Cancel",
  children,
  confirmDisabled = false,
  confirmLabel,
  confirmPendingLabel,
  description,
  details,
  onConfirm,
  onOpenChange,
  open,
  returnFocusTo,
  title,
  tone = "default",
}: ConfirmDialogProps) {
  const pending = confirmPendingLabel !== undefined;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        description={description}
        details={details}
        footer={
          <>
            <Button
              onClick={() => onOpenChange(false)}
              size="sm"
              variant="ghost"
            >
              {cancelLabel}
            </Button>
            <Button
              // Disabling the pressed button would drop keyboard focus out of the dialog.
              aria-busy={pending || undefined}
              aria-disabled={pending || undefined}
              disabled={confirmDisabled}
              onClick={pending ? undefined : onConfirm}
              size="sm"
              variant={CONFIRM_VARIANT[tone]}
            >
              {confirmPendingLabel ?? confirmLabel}
            </Button>
          </>
        }
        returnFocusTo={returnFocusTo}
        title={title}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
