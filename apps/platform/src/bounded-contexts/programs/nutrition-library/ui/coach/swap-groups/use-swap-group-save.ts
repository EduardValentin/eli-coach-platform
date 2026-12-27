import type { SwapGroupDraftProblems } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useFetcher, useRevalidator } from "react-router";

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
  const { data, state, submit } = useFetcher<unknown>();
  const { revalidate } = useRevalidator();
  const [saving, setSaving] = useState(false);
  const settledAnswer = useRef<unknown>(undefined);

  const settle = useEffectEvent((outcome: SwapGroupSaveOutcome) => {
    setSaving(false);
    onSettled(outcome);
  });

  // The outcome is handed over once the page shows what the server holds. The
  // router has read the page again by the time a save that went through leaves
  // the fetcher idle. It does not after a refusal, which comes from a change
  // the page has not read.
  useEffect(() => {
    if (
      state !== "idle" ||
      data === undefined ||
      data === settledAnswer.current
    ) {
      return;
    }

    settledAnswer.current = data;
    const outcome = outcomeOf(data);

    if (outcome.status === "refused" || outcome.status === "not-found") {
      void revalidate().finally(() => settle(outcome));
    } else {
      settle(outcome);
    }
  }, [data, revalidate, state]);

  const save = (swapGroupId: string | null, request: SwapGroupRequest) => {
    if (saving) return;

    setSaving(true);
    void submit(request, {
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
