export type PlaceableFood = {
  foodId: string;
  name: string;
  category: string;
  icon: string;
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  defaultPortionGrams: number;
};

type PlaceableIngredient = {
  foodId: string;
  name: string;
  grams: number;
  method: string;
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  allergens: string[] | null;
};

export type PlaceableRecipe = {
  recipeId: string;
  name: string;
  icon: string | null;
  prepMinutes: number;
  cookMinutes: number;
  instructions: string;
  tagIds: string[];
  ingredients: PlaceableIngredient[];
};

type MealTimeTag = { id: string; label: string };

export type PlaceableNutrition = {
  foods: PlaceableFood[];
  recipes: PlaceableRecipe[];
  mealTimeTags: MealTimeTag[];
};

export type NutritionOwnershipQuestion = {
  coachAccountId: string;
  foodIds: readonly string[];
  recipeIds: readonly string[];
};

export type FoodAllergensQuestion = {
  coachAccountId: string;
  foodIds: readonly string[];
};

export type FoodAllergensDto = {
  foodId: string;
  allergens: string[] | null; // null when nobody checked the food
};

export interface PlaceableNutritionFacade {
  listPlaceable(coachAccountId: string): Promise<PlaceableNutrition>;
  allergensOfFoods(
    question: FoodAllergensQuestion,
  ): Promise<FoodAllergensDto[]>;
  /**
   * Answers for any food, whoever owns it and archived or not: the caller
   * decides who may read before it asks.
   */
  allergensOfFoodsByIds(
    foodIds: readonly string[],
  ): Promise<FoodAllergensDto[]>;
  ownsAll(question: NutritionOwnershipQuestion): Promise<boolean>;
}
