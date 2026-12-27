import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

export function swapGroupNamesByFoodId(
  swapGroups: readonly SwapGroupView[],
): ReadonlyMap<string, string> {
  return new Map(
    swapGroups.flatMap(({ foodIds, name }) =>
      foodIds.map((foodId) => [foodId, name] as const),
    ),
  );
}
