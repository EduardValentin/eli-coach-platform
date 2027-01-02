type ClientCoachingFactsDto = {
  primaryGoal: string | null;
  level: "beginner" | "intermediate" | "advanced";
  trainingDays: number;
  sessionMinutes: number;
  equipment: string[];
  trainingPlace: string | null;
  limitations: string;
};

type EquipmentOptionDto = {
  equipment: string;
  exclusive: boolean;
};

export type ClientCoachingDto = {
  clientId: string;
  answersApproved: boolean;
  coachingFacts: ClientCoachingFactsDto | null;
  equipmentOptions: EquipmentOptionDto[];
  primaryGoalOptions: string[];
};

type ClientMealHabitsDto = {
  mainMeals: 1 | 2 | 3 | 4; // 4 stands for four or more
  snacks: 0 | 1 | 2 | 3; // 3 stands for three or more
  firstMeal: "before-7" | "7-to-9" | "9-to-11" | "after-11" | "skipped";
  lastMeal: "before-18" | "18-to-20" | "20-to-22" | "after-22";
};

export type ClientNutritionFactsDto = {
  clientId: string;
  weightKg: number | null;
  weightRecordedAt: string | null;
  heightCm: number | null;
  activityLevel:
    "Mostly sitting" | "Lightly active" | "Active" | "Very active" | null;
  healthFlags: {
    chronicCondition: boolean;
    chronicMedication: boolean;
    pregnant: boolean;
    postpartum: boolean;
    breastfeeding: boolean;
  };
  mealHabits: ClientMealHabitsDto | null;
};

export type ClientCycleFactsDto = {
  clientId: string;
  cycleMode: "adapted" | "general" | null;
  lastPeriodStart: string | null; // YYYY-MM-DD
  cycleLengthDays: number | null;
};

type AllergenDto =
  | "gluten"
  | "crustaceans"
  | "eggs"
  | "fish"
  | "peanuts"
  | "soy"
  | "milk"
  | "tree-nuts"
  | "celery"
  | "mustard"
  | "sesame"
  | "sulphites"
  | "lupin"
  | "molluscs";

export type ClientAllergensDto = { clientId: string } & (
  | { status: "not-approved" }
  | { status: "not-asked" }
  | { status: "none" }
  | { status: "recorded"; known: AllergenDto[]; inOwnWords: string[] }
);

export type ClientEquipmentSaveDto = {
  clientId: string;
  equipment: string[];
};

export type ClientEquipmentSaveOutcomeDto = {
  status:
    | "saved"
    | "unchanged"
    | "not-found"
    | "not-seeded"
    | "unknown-equipment"
    | "invalid"
    | "changed-meanwhile";
};

export interface ClientCoachingFacade {
  allergensOf(clientId: string): Promise<ClientAllergensDto>;
  coachingOf(clientId: string): Promise<ClientCoachingDto>;
  cycleFactsOf(clientId: string): Promise<ClientCycleFactsDto>;
  nutritionFactsOf(clientId: string): Promise<ClientNutritionFactsDto>;
  saveEquipment(
    save: ClientEquipmentSaveDto,
  ): Promise<ClientEquipmentSaveOutcomeDto>;
}
