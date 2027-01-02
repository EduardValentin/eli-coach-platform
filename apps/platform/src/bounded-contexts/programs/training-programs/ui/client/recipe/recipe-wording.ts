import type { OwnRecipe } from "~/bounded-contexts/programs/training-programs/public/own-recipe";
import { WEEKDAY_LABELS } from "~/bounded-contexts/programs/training-programs/public/program-editing";

type PlacedRecipeFacts = Pick<
  OwnRecipe,
  "weekday" | "mealName" | "servings" | "minutes"
>;

export function servingsText(servings: number): string {
  const amount = servings.toLocaleString("en-US", { maximumFractionDigits: 2 });

  return `${amount} ${servings === 1 ? "serving" : "servings"}`;
}

export function recipeMeta({
  weekday,
  mealName,
  servings,
  minutes,
}: PlacedRecipeFacts): { place: string; amount: string } {
  const amount = servingsText(servings);

  return {
    place: `${WEEKDAY_LABELS[weekday]} · ${mealName}`,
    amount: minutes > 0 ? `${amount} · ${minutes} min` : amount,
  };
}
