import { ConfirmDialog } from "~/shared/design-system/overlays";
import { Alert } from "~/shared/design-system/primitives";
import { toast } from "~/shared/design-system/toast";
import { useState, type RefObject } from "react";

import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import {
  useSwapGroupDeletion,
  type SwapGroupDeletionOutcome,
} from "./use-swap-group-deletion";

type DeletionFailure = Exclude<SwapGroupDeletionOutcome["status"], "deleted">;

const DELETION_FAILURE_COPY: Readonly<Record<DeletionFailure, string>> = {
  failed: "We couldn't delete the swap group. Try again in a moment.",
  "not-found": "This swap group no longer exists.",
};

type SwapGroupDeleteConfirmationProps = {
  swapGroup: SwapGroupView;
  open: boolean;
  onCancel: () => void;
  onDeleted: () => void;
  returnFocusTo: RefObject<HTMLElement | null>;
};

export function SwapGroupDeleteConfirmation({
  swapGroup,
  open,
  onCancel,
  onDeleted,
  returnFocusTo,
}: SwapGroupDeleteConfirmationProps) {
  const [failure, setFailure] = useState<DeletionFailure | null>(null);

  const { deleteSwapGroup, deleting } = useSwapGroupDeletion(({ status }) => {
    if (status === "deleted") {
      toast.success("Swap group deleted");
      onDeleted();
    } else {
      setFailure(status);
    }
  });

  const confirm = () => {
    setFailure(null);
    deleteSwapGroup(swapGroup.id);
  };

  const cancelUnlessDeleting = () => {
    if (deleting) return;

    setFailure(null);
    onCancel();
  };

  return (
    <ConfirmDialog
      confirmLabel="Delete group"
      confirmPendingLabel={deleting ? "Deleting…" : undefined}
      description="Its foods stay in your library."
      onConfirm={confirm}
      onOpenChange={cancelUnlessDeleting}
      open={open}
      returnFocusTo={returnFocusTo}
      title={`Delete “${swapGroup.name}”?`}
      tone="destructive"
    >
      {failure && <Alert>{DELETION_FAILURE_COPY[failure]}</Alert>}
    </ConfirmDialog>
  );
}
