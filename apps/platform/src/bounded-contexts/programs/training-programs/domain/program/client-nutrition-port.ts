import type { ActivityLevel } from "./daily-targets";
import type { HealthFlags } from "./target-warnings";

export type ClientNutritionFacts = {
  dateOfBirth: string;
  weightKg: number | null;
  heightCm: number | null;
  activityLevel: ActivityLevel | null;
  healthFlags: HealthFlags;
};

export interface ClientNutritionPort {
  factsOf(clientId: string): Promise<ClientNutritionFacts>;
}
