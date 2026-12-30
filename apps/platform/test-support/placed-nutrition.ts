import type {
  FilledMeal,
  ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

const VALUES = { kcal: 100, protein: 5, carb: 15, fat: 2 };

const FILLED_LUNCH: FilledMeal = {
  day: "mon",
  mealId: "lunch",
  items: [
    {
      id: "item-banana",
      kind: "food",
      foodId: "banana",
      name: "Banana",
      icon: "fruit",
      grams: 120,
      per100g: VALUES,
    },
    {
      id: "item-porridge",
      kind: "recipe",
      recipeId: "porridge",
      name: "Porridge",
      icon: "pot",
      prepMinutes: 5,
      cookMinutes: 10,
      instructions: "Simmer the oats.",
      ingredients: [
        {
          foodId: "oats",
          name: "Oats",
          grams: 40,
          method: "boiled",
          per100g: VALUES,
        },
      ],
    },
  ],
};

/** The content with a Monday lunch that places the food "banana" and the recipe "porridge", made of the food "oats". */
export function withFilledLunch(content: ProgramContent): ProgramContent {
  return {
    ...content,
    nutrition: {
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [FILLED_LUNCH],
      },
    },
  };
}
