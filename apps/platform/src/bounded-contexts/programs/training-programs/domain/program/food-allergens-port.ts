import type { FoodAllergens } from "./nutrition-warnings";

export type FoodAllergensQuestion = {
  coachAccountId: string;
  foodIds: readonly string[];
};

export interface FoodAllergensPort {
  allergensOf(question: FoodAllergensQuestion): Promise<FoodAllergens>;
  /** Asked for the foods a program's versions hold, where no coach is at hand. */
  allergensOfPlaced(foodIds: readonly string[]): Promise<FoodAllergens>;
}
