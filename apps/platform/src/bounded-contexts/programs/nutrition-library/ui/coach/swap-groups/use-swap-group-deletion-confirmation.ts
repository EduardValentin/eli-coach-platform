import { toast } from "~/shared/design-system/toast";
import { useState } from "react";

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

type AskedDeletion = { swapGroup: SwapGroupView; confirming: boolean };

export type SwapGroupDeletionConfirmation = {
  swapGroup: SwapGroupView;
  confirming: boolean;
  deleting: boolean;
  problem: string | undefined;
  onCancel: () => void;
  onConfirm: () => void;
};

type DeletionConfirmationHandling = {
  onCancelled: (swapGroup: SwapGroupView) => void;
  onDeleted: () => void;
};

export function useSwapGroupDeletionConfirmation({
  onCancelled,
  onDeleted,
}: DeletionConfirmationHandling) {
  const [asked, setAsked] = useState<AskedDeletion | null>(null);
  const [failure, setFailure] = useState<DeletionFailure | null>(null);

  // The group stays known after the answer, so a closing dialog keeps its title.
  const stopAsking = () =>
    setAsked((current) => current && { ...current, confirming: false });

  const { deleteSwapGroup, deleting } = useSwapGroupDeletion(({ status }) => {
    if (status === "deleted") {
      toast.success("Swap group deleted");
      onDeleted();
      stopAsking();
    } else {
      setFailure(status);
    }
  });

  const ask = (swapGroup: SwapGroupView) => {
    if (deleting) return;

    setFailure(null);
    setAsked({ swapGroup, confirming: true });
  };

  const confirmation: SwapGroupDeletionConfirmation | null = asked && {
    ...asked,
    deleting,
    problem: failure ? DELETION_FAILURE_COPY[failure] : undefined,
    onCancel: () => {
      if (deleting) return;

      setFailure(null);
      onCancelled(asked.swapGroup);
      stopAsking();
    },
    onConfirm: () => {
      setFailure(null);
      deleteSwapGroup(asked.swapGroup.id);
    },
  };

  return { ask, asked, confirmation, forget: () => setAsked(null) };
}
