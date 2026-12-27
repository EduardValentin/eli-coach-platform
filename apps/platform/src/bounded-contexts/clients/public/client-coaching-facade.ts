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

export type ClientNutritionFactsDto = {
  clientId: string;
  weightKg: number | null;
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
};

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
  coachingOf(clientId: string): Promise<ClientCoachingDto>;
  nutritionFactsOf(clientId: string): Promise<ClientNutritionFactsDto>;
  saveEquipment(
    save: ClientEquipmentSaveDto,
  ): Promise<ClientEquipmentSaveOutcomeDto>;
}
