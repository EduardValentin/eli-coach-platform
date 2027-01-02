import { useSettledRequest } from "~/shared/design-system/lib";
import { z } from "zod";

import { ownRecipeSwapPath } from "~/bounded-contexts/programs/training-programs/public/paths";

const RECIPE_SWAP_REFUSALS = [
  "day-passed",
  "plan-changed",
  "not-offered",
] as const;

export type RecipeSwapRefusal = (typeof RECIPE_SWAP_REFUSALS)[number];

export type RecipeSwapOutcome =
  | { status: "saved" }
  | { status: "refused"; reason: RecipeSwapRefusal }
  | { status: "failed" };

/** `day` is an ISO calendar day. */
type SwappedRecipe = {
  versionNumber: number;
  day: string;
  placedRecipeId: string;
};

const savedAnswerSchema = z.object({
  outcome: z.enum(["swapped", "undone"]),
});

const refusedAnswerSchema = z.object({
  outcome: z.literal("refused"),
  reason: z.enum(RECIPE_SWAP_REFUSALS),
});

function outcomeOf(answer: unknown): RecipeSwapOutcome {
  if (savedAnswerSchema.safeParse(answer).success) return { status: "saved" };

  const refused = refusedAnswerSchema.safeParse(answer);

  return refused.success
    ? { status: "refused", reason: refused.data.reason }
    : { status: "failed" };
}

/** Swaps a recipe for a date and undoes it; a refusal means her page is out of date, so it is read again before the outcome is handed over. */
export function useRecipeSwap(onSettled: (outcome: RecipeSwapOutcome) => void) {
  const { pending, send } = useSettledRequest({
    outcomeOf,
    onSettled,
    staleStatuses: ["refused"],
  });

  return {
    pending,
    swap: ({
      versionNumber,
      ...swap
    }: SwappedRecipe & { alternativeId: string }) =>
      send(swap, {
        action: ownRecipeSwapPath(versionNumber),
        encType: "application/json",
        method: "post",
      }),
    undo: ({ versionNumber, ...swap }: SwappedRecipe) =>
      send(swap, {
        action: ownRecipeSwapPath(versionNumber),
        encType: "application/json",
        method: "delete",
      }),
  };
}
