import { ALLERGEN_NAMES } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import { countedInEnglish } from "~/bounded-contexts/programs/training-programs/public/document-wording-grammar";
import {
  WEEKDAY_LABELS,
  type AllergenKey,
  type NutritionWarning,
  type PlacedFoodPlace,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { ingredientLabel, ingredientName } from "./ingredient-label";
import { mealInSentence } from "./meal-in-sentence";

const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });
const NAME_BY_KEY: Readonly<Record<AllergenKey, string>> = ALLERGEN_NAMES;

function allergenList(allergens: readonly AllergenKey[]): string {
  return LIST.format(
    allergens.map((allergen) => NAME_BY_KEY[allergen].toLowerCase()),
  );
}

function allergenText(
  allergens: readonly AllergenKey[],
  { slot, mealName, foodName, recipeName, method }: PlacedFoodPlace,
): string {
  const food =
    recipeName === null
      ? foodName
      : ingredientLabel({ name: foodName, method }, recipeName);

  return `${WEEKDAY_LABELS[slot.day]} ${mealInSentence(mealName)} contains ${allergenList(allergens)} (${food}).`;
}

function uncheckedText({
  slot,
  mealName,
  foodName,
  recipeName,
  method,
}: PlacedFoodPlace): string {
  const food = ingredientName({ name: foodName, method });
  const meal = `${WEEKDAY_LABELS[slot.day]}’s ${mealInSentence(mealName)}`;
  const recipe = recipeName === null ? "" : ` (${recipeName})`;

  return `${food} in ${meal}${recipe} is not checked.`;
}

export function nutritionWarningText(
  warning: NutritionWarning,
  clientFirstName: string,
): string {
  switch (warning.code) {
    case "empty-meals":
      return `${countedInEnglish(warning.count, "meal")} ${warning.count === 1 ? "is" : "are"} empty.`;
    case "day-off-target":
      return `${WEEKDAY_LABELS[warning.day]} is ${formatCalories(Math.abs(warning.difference))} kcal ${warning.difference > 0 ? "over" : "under"}.`;
    case "allergen-in-food":
      return allergenText(warning.allergens, warning);
    case "unchecked-food":
      return uncheckedText(warning);
    case "own-word-allergens":
      return `${clientFirstName}’s own words need a check by hand: ${warning.entries.join(", ")}.`;
    case "allergens-not-asked":
      return `${clientFirstName} has not been asked about allergies.`;
  }
}
