import { SheetDialogActions } from "~/shared/design-system/layout";
import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { ConfirmDialog } from "~/shared/design-system/overlays";
import { Alert, Button } from "~/shared/design-system/primitives";
import { useId, type Ref, type RefObject } from "react";

import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import type { SwapGroupDeletionConfirmation } from "./use-swap-group-deletion-confirmation";

const CONFIRM = "Delete group";
const DELETING = "Deleting…";
const CONSEQUENCE = "Its foods stay in your library.";

function questionAbout({ name }: SwapGroupView): string {
  return `Delete “${name}”?`;
}

type SwapGroupDeleteDialogProps = {
  confirmation: SwapGroupDeletionConfirmation;
  returnFocusTo: RefObject<HTMLElement | null>;
};

export function SwapGroupDeleteDialog({
  confirmation,
  returnFocusTo,
}: SwapGroupDeleteDialogProps) {
  const { swapGroup, confirming, deleting, problem, onCancel, onConfirm } =
    confirmation;

  return (
    <ConfirmDialog
      confirmLabel={CONFIRM}
      confirmPendingLabel={deleting ? DELETING : undefined}
      description={CONSEQUENCE}
      onConfirm={onConfirm}
      onOpenChange={onCancel}
      open={confirming}
      returnFocusTo={returnFocusTo}
      title={questionAbout(swapGroup)}
      tone="destructive"
    >
      {problem && <Alert>{problem}</Alert>}
    </ConfirmDialog>
  );
}

type SwapGroupDeleteFooterProps = {
  confirmation: SwapGroupDeletionConfirmation;
  cancelRef: Ref<HTMLButtonElement>;
};

/** The same question, asked where the list's actions were. */
export function SwapGroupDeleteFooter({
  confirmation,
  cancelRef,
}: SwapGroupDeleteFooterProps) {
  const { swapGroup, deleting, problem, onCancel, onConfirm } = confirmation;
  const questionId = useId();
  const consequenceId = useId();

  return (
    <div
      aria-describedby={consequenceId}
      aria-labelledby={questionId}
      className="grid grid-cols-1 gap-4"
      role="group"
    >
      <div className="grid grid-cols-1 gap-1">
        <p className={cn(WIDGET_TITLE_CLASS, "wrap-anywhere")} id={questionId}>
          {questionAbout(swapGroup)}
        </p>
        <p className="text-sm text-text-secondary" id={consequenceId}>
          {CONSEQUENCE}
        </p>
      </div>
      {problem && <Alert>{problem}</Alert>}
      <SheetDialogActions>
        <Button
          // Disabling the pressed button would drop keyboard focus out of the drawer.
          aria-busy={deleting || undefined}
          aria-disabled={deleting || undefined}
          onClick={deleting ? undefined : onConfirm}
          size="md"
          variant="destructive"
        >
          {deleting ? DELETING : CONFIRM}
        </Button>
        <Button
          disabled={deleting}
          onClick={onCancel}
          ref={cancelRef}
          size="md"
          variant="outline"
        >
          Cancel
        </Button>
      </SheetDialogActions>
    </div>
  );
}
