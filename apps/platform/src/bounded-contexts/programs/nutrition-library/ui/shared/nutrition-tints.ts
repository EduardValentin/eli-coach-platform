import type { FoodCategory } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

export const CATEGORY_DOT: Readonly<Record<FoodCategory, string>> = {
  protein: "bg-tint-red",
  carb: "bg-tint-blue",
  fat: "bg-tint-amber",
  legume: "bg-tint-green",
  extra: "bg-tint-violet",
  seasoning: "bg-tint-teal",
};
