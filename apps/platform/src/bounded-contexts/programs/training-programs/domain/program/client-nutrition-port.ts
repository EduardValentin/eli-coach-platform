import type { ActivityLevel } from "./daily-targets";
import type { MealHabits } from "./meal-suggestion";
import type { HealthFlags } from "./target-warnings";

export type ClientNutritionFacts = {
  dateOfBirth: string;
  weightKg: number | null;
  weightRecordedAt: string | null;
  heightCm: number | null;
  activityLevel: ActivityLevel | null;
  healthFlags: HealthFlags;
  mealHabits: MealHabits | null;
};

export interface ClientNutritionPort {
  factsOf(clientId: string): Promise<ClientNutritionFacts>;
}
