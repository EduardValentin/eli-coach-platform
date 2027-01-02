import type { FoodAllergens } from "./nutrition-warnings";

export type FoodAllergensQuestion = {
  coachAccountId: string;
  foodIds: readonly string[];
};

export interface FoodAllergensPort {
  allergensOf(question: FoodAllergensQuestion): Promise<FoodAllergens>;
}
