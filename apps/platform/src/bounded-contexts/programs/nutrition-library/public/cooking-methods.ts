import {
  COOKING_METHODS,
  type CookingMethod,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

export const COOKING_METHOD_LABELS: Readonly<Record<CookingMethod, string>> = {
  raw: "Raw",
  boiled: "Boiled",
  grilled: "Grilled",
  baked: "Baked",
  "pan-fried": "Pan-fried",
  steamed: "Steamed",
};

/** The label of a method kept as text in a placed copy; a method no longer known reads as it was kept. */
export function cookingMethodLabelOf(method: string): string {
  const known = COOKING_METHODS.find((candidate) => candidate === method);

  return known ? COOKING_METHOD_LABELS[known] : method;
}
