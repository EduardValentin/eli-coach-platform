import { useSaveFetcher, type SaveOutcome } from "~/shared/design-system/lib";
import { ConfirmDialog } from "~/shared/design-system/overlays";
import { Alert } from "~/shared/design-system/primitives";
import { useState, type RefObject } from "react";
import { useNavigate } from "react-router";

import { programDraftDiscardPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import { discardAnswerReaders } from "~/bounded-contexts/programs/training-programs/public/program-publication";

import type { DraftSaving } from "./use-autosaved-draft";

type DiscardDraftDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  saving: DraftSaving;
  returnFocusTo: RefObject<HTMLElement | null>;
  basedOnVersion?: number;
};

function lostText(basedOnVersion: number | undefined): string {
  return basedOnVersion
    ? `Everything you changed since version ${basedOnVersion} is lost.`
    : "Nothing has been published yet, so the whole program is deleted.";
}

export function DiscardDraftDialog({
  open,
  onOpenChange,
  clientId,
  saving,
  returnFocusTo,
  basedOnVersion,
}: DiscardDraftDialogProps) {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  const settle = (outcome: SaveOutcome<"not-a-draft">) => {
    if (outcome.status === "saved") {
      saving.stopSaving();
      void navigate(outcome.redirectTo);
      return;
    }
    // Version 1 was published on another screen, so trying again can never
    // work: the changed-elsewhere dialog takes over with Reload.
    if (outcome.status === "refused") {
      saving.markChangedElsewhere();
      return;
    }
    setFailed(true);
  };

  const { save, saving: discarding } = useSaveFetcher({
    target: { action: programDraftDiscardPath(clientId), method: "post" },
    ...discardAnswerReaders,
    onSettled: settle,
  });

  function discard() {
    setFailed(false);
    save({});
  }

  function changeOpen(next: boolean) {
    setFailed(false);
    onOpenChange(next);
  }

  return (
    <ConfirmDialog
      cancelLabel="Keep editing"
      confirmLabel="Discard draft"
      confirmPendingLabel={discarding ? "Discarding…" : undefined}
      description={lostText(basedOnVersion)}
      onConfirm={discard}
      onOpenChange={changeOpen}
      open={open}
      returnFocusTo={returnFocusTo}
      title="Discard this draft?"
      tone="destructive"
    >
      {failed && (
        <Alert data-parity="discard-failed">
          The draft wasn’t discarded and nothing changed. Try again.
        </Alert>
      )}
    </ConfirmDialog>
  );
}
