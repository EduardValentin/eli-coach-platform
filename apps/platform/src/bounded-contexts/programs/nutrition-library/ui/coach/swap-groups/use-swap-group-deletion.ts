import { swapGroupPath } from "~/bounded-contexts/programs/nutrition-library/public/paths";
import {
  swapGroupDeletedAnswerSchema,
  swapGroupNotFoundAnswerSchema,
} from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import { useSwapGroupRequest } from "./use-swap-group-request";

export type SwapGroupDeletionOutcome =
  { status: "deleted" } | { status: "not-found" } | { status: "failed" };

function outcomeOf(answer: unknown): SwapGroupDeletionOutcome {
  if (swapGroupDeletedAnswerSchema.safeParse(answer).success) {
    return { status: "deleted" };
  }

  if (swapGroupNotFoundAnswerSchema.safeParse(answer).success) {
    return { status: "not-found" };
  }

  return { status: "failed" };
}

export function useSwapGroupDeletion(
  onSettled: (outcome: SwapGroupDeletionOutcome) => void,
) {
  const { pending: deleting, send } = useSwapGroupRequest({
    outcomeOf,
    onSettled,
  });

  const deleteSwapGroup = (swapGroupId: string) =>
    send(null, { action: swapGroupPath(swapGroupId), method: "delete" });

  return { deleteSwapGroup, deleting };
}
