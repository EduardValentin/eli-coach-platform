import type { FoodFields } from "./food-requests";
import type { RecipeFields } from "./recipe-requests";

type SampleIngredient = { food: FoodFields; grams: number; method: string };

export type SampleRecipe = Omit<RecipeFields, "ingredients"> & {
  ingredients: readonly SampleIngredient[];
};

const UNTAGGED = { tagIds: [], allergens: [] } as const;

const SKYR: FoodFields = {
  ...UNTAGGED,
  name: "Skyr",
  category: "protein",
  icon: "dairy",
  kcal: 63,
  protein: 11,
  carb: 4,
  fat: 0.2,
  defaultPortionGrams: 200,
};

const OATS: FoodFields = {
  ...UNTAGGED,
  name: "Oats",
  category: "carb",
  icon: "grain",
  kcal: 389,
  protein: 16.9,
  carb: 66.3,
  fat: 6.9,
  defaultPortionGrams: 40,
};

const RICE: FoodFields = {
  ...UNTAGGED,
  name: "Rice",
  category: "carb",
  icon: "grain",
  kcal: 360,
  protein: 7,
  carb: 79,
  fat: 0.6,
  defaultPortionGrams: 80,
};

const EGGS: FoodFields = {
  ...UNTAGGED,
  name: "Eggs",
  category: "protein",
  icon: "egg",
  kcal: 155,
  protein: 13,
  carb: 1.1,
  fat: 11,
  defaultPortionGrams: 120,
};

export const BANANA: FoodFields = {
  ...UNTAGGED,
  name: "Banana",
  category: "carb",
  icon: "banana",
  kcal: 89,
  protein: 1.1,
  carb: 22.8,
  fat: 0.3,
  defaultPortionGrams: 120,
};

export const APPLE: FoodFields = {
  ...UNTAGGED,
  name: "Apple",
  category: "carb",
  icon: "apple",
  kcal: 52,
  protein: 0.3,
  carb: 14,
  fat: 0.2,
  defaultPortionGrams: 150,
};

export const SKYR_BOWL: SampleRecipe = {
  name: "Skyr bowl",
  ingredients: [
    { food: SKYR, grams: 200, method: "raw" },
    { food: OATS, grams: 40, method: "raw" },
  ],
  prepMinutes: 5,
  cookMinutes: 0,
  instructions: "Stir the oats into the skyr.",
  icon: "meal",
  tagIds: ["mt-breakfast"],
};

export const RICE_PILAF: SampleRecipe = {
  name: "Rice pilaf",
  ingredients: [{ food: RICE, grams: 80, method: "boiled" }],
  prepMinutes: 5,
  cookMinutes: 15,
  instructions: "Simmer the rice until the water is gone.",
  icon: "pot",
  tagIds: ["mt-lunch"],
};

export const BOILED_EGGS: SampleRecipe = {
  name: "Boiled eggs",
  ingredients: [{ food: EGGS, grams: 120, method: "boiled" }],
  prepMinutes: 2,
  cookMinutes: 8,
  instructions: "Boil the eggs for eight minutes.",
  icon: "eggs",
  tagIds: ["mt-breakfast"],
};

export const FOOD_LIBRARY: readonly FoodFields[] = [
  SKYR,
  OATS,
  RICE,
  EGGS,
  BANANA,
  APPLE,
];

export const RECIPE_LIBRARY: readonly SampleRecipe[] = [
  SKYR_BOWL,
  RICE_PILAF,
  BOILED_EGGS,
];
