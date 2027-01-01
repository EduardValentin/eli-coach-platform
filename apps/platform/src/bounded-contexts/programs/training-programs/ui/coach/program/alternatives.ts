import { ALLERGEN_NAMES } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import {
  RecipeSafety,
  type ClientAllergens,
  type PlaceableRecipe,
  type RecipeSafetyFinding,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

export type AlternativesList = "suggested" | "all";
export type MealPanelClient = { firstName: string; allergens: ClientAllergens };

const MINUS = "\u2212";
const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });
const NAMES_BY_ALLERGEN: Readonly<Partial<Record<string, string>>> =
  ALLERGEN_NAMES;

export function signedCalories(difference: number): string {
  const amount = `${formatCalories(Math.abs(difference))} kcal`;
  if (difference === 0) return amount;

  return `${difference > 0 ? "+" : MINUS}${amount}`;
}

export function safetyOf(
  recipe: PlaceableRecipe,
  allergens: ClientAllergens,
): RecipeSafetyFinding {
  return RecipeSafety.of(allergens, recipe.ingredients);
}

export function reasonLinesOf({
  allergens,
  uncheckedFoods,
}: RecipeSafetyFinding): string[] {
  const names = allergens.map((allergen) =>
    (NAMES_BY_ALLERGEN[allergen] ?? allergen).toLowerCase(),
  );

  return [
    ...(names.length > 0 ? [`Contains ${LIST.format(names)}`] : []),
    ...(uncheckedFoods.length > 0
      ? [`${uncheckedFoods.join(", ")} · Not checked`]
      : []),
  ];
}
