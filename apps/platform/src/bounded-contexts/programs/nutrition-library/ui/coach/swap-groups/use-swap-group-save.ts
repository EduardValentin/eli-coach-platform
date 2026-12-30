import type { SwapGroupDraftProblems } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { useSettledRequest } from "~/shared/design-system/lib";

import {
  NUTRITION_LIBRARY_API_PATHS,
  swapGroupPath,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import {
  swapGroupNotFoundAnswerSchema,
  swapGroupProblemsAnswerSchema,
  swapGroupSavedAnswerSchema,
  type SwapGroupRequest,
} from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

export type SwapGroupSaveOutcome =
  | { status: "saved"; swapGroupId: string }
  | { status: "refused"; problems: SwapGroupDraftProblems }
  | { status: "not-found" }
  | { status: "failed" };

function outcomeOf(answer: unknown): SwapGroupSaveOutcome {
  const saved = swapGroupSavedAnswerSchema.safeParse(answer);
  if (saved.success) {
    return { status: "saved", swapGroupId: saved.data.swapGroupId };
  }

  const refused = swapGroupProblemsAnswerSchema.safeParse(answer);
  if (refused.success) {
    return { status: "refused", problems: refused.data.problems };
  }

  if (swapGroupNotFoundAnswerSchema.safeParse(answer).success) {
    return { status: "not-found" };
  }

  return { status: "failed" };
}

export function useSwapGroupSave(
  onSettled: (outcome: SwapGroupSaveOutcome) => void,
) {
  const { pending: saving, send } = useSettledRequest({
    outcomeOf,
    onSettled,
    staleStatuses: ["refused", "not-found"],
  });

  const save = (swapGroupId: string | null, request: SwapGroupRequest) => {
    send(request, {
      action:
        swapGroupId === null
          ? NUTRITION_LIBRARY_API_PATHS.swapGroups
          : swapGroupPath(swapGroupId),
      encType: "application/json",
      method: swapGroupId === null ? "post" : "put",
    });
  };

  return { save, saving };
}
