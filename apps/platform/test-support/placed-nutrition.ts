import type {
  FilledMeal,
  PlacedAlternative,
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

function recipeMadeOf(id: string, ...foodIds: string[]): PlacedAlternative {
  return {
    id,
    kind: "recipe",
    recipeId: `library-${id}`,
    name: id,
    icon: null,
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "",
    ingredients: foodIds.map((foodId) => ({
      foodId,
      name: foodId,
      grams: 100,
      method: "raw",
      per100g: VALUES,
    })),
  };
}

/**
 * The content with a Monday lunch that places the recipe "pilaf", made of the
 * food "rice", with the alternatives "tuna-bowl", made of "rice" and "tuna",
 * and "turkey-wrap", made of "wrap" and "turkey"; and a Tuesday lunch that
 * places "soup", made of "stock", with the alternative "broth", made of "stock".
 */
export function withSwappableLunches(content: ProgramContent): ProgramContent {
  return {
    ...content,
    nutrition: {
      mealPlan: {
        meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
        filledMeals: [
          {
            day: "mon",
            mealId: "lunch",
            items: [
              {
                ...recipeMadeOf("pilaf", "rice"),
                alternatives: [
                  recipeMadeOf("tuna-bowl", "rice", "tuna"),
                  recipeMadeOf("turkey-wrap", "wrap", "turkey"),
                ],
              },
            ],
          },
          {
            day: "tue",
            mealId: "lunch",
            items: [
              {
                ...recipeMadeOf("soup", "stock"),
                alternatives: [recipeMadeOf("broth", "stock")],
              },
            ],
          },
        ],
      },
    },
  };
}
