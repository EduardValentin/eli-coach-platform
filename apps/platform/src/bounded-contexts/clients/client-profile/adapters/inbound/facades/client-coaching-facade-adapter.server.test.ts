import { describe, expect, it } from "vitest";

import {
  ClientCoaching,
  ReadClientAllergensUseCase,
} from "~/bounded-contexts/clients/client-profile/domain/client-coaching";
import type {
  ReadClientCoachingUseCase,
  ReadClientCycleFactsUseCase,
  ReadClientNutritionFactsUseCase,
  SaveClientEquipmentUseCase,
} from "~/bounded-contexts/clients/client-profile/domain/client-coaching";
import {
  ClientProfile,
  type ClientAllergens,
} from "~/bounded-contexts/clients/client-profile/domain/client-profile";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { ClientCoachingFacadeAdapter } from "./client-coaching-facade-adapter.server";

const SEEDED_AT = new Date("2026-09-30T10:00:00.000Z");

const PROFILE = ClientProfile.reconstitute({
  clientId: "client-1",
  coaching: {
    heightCm: 168,
    trainingDays: 3,
    sessionMinutes: 45,
    equipment: ["Dumbbells"],
    trainingPlace: "Home",
    limitations: "Left knee, no deep lunges",
    level: "beginner",
    primaryGoal: "Build muscle",
    goalWeightKg: null,
    activityLevel: null,
    cycleMode: "adapted",
    dietaryRestrictions: "None",
    allergens: null,
  },
  coachNotes: null,
  coachingSeededAt: SEEDED_AT,
  progressPhotosConsentedAt: null,
  createdAt: SEEDED_AT,
  updatedAt: SEEDED_AT,
});

const NUTRITION_FACTS = {
  clientId: "client-1",
  weightKg: 70.6,
  weightRecordedAt: "2026-11-20T08:00:00.000Z",
  heightCm: 168,
  activityLevel: "Lightly active",
  healthFlags: {
    chronicCondition: true,
    chronicMedication: false,
    pregnant: false,
    postpartum: true,
    breastfeeding: true,
  },
  mealHabits: {
    mainMeals: 3,
    snacks: 1,
    firstMeal: "7-to-9",
    lastMeal: "18-to-20",
  },
};

const CYCLE_FACTS = {
  clientId: "client-1",
  cycleMode: "adapted",
  lastPeriodStart: "2026-12-09",
  cycleLengthDays: 29,
};

function profileWithAllergens(allergens: ClientAllergens): ClientProfile {
  const snapshot = PROFILE.toSnapshot();

  return ClientProfile.reconstitute({
    ...snapshot,
    coaching: snapshot.coaching && { ...snapshot.coaching, allergens },
  });
}

function clientCoachingFacadeAdapterOver(
  coaching: ClientCoaching,
  nutritionFacts: object = NUTRITION_FACTS,
) {
  const savedEquipment: unknown[] = [];
  const steps: string[] = [];
  const stored: { profile: ClientProfile | null } = { profile: PROFILE };
  const recordingUnitOfWork: UnitOfWork = async (work) => {
    steps.push("unit of work opened");
    const result = await work();
    steps.push("unit of work closed");

    return result;
  };

  return {
    clientCoachingFacadeAdapter: new ClientCoachingFacadeAdapter({
      readClientAllergensUseCase: new ReadClientAllergensUseCase({
        clientProfilesPort: {
          findByClientId: async (clientId) => {
            steps.push(`profile read for ${clientId}`);

            return stored.profile;
          },
        },
      }),
      readClientCoachingUseCase: {
        execute: async () => coaching,
      } as unknown as ReadClientCoachingUseCase,
      readClientCycleFactsUseCase: {
        execute: async (clientId: string) => {
          steps.push(`cycle facts read for ${clientId}`);

          return { ...CYCLE_FACTS, cycleRegularity: "Yes, and it's regular" };
        },
      } as unknown as ReadClientCycleFactsUseCase,
      readClientNutritionFactsUseCase: {
        execute: async (clientId: string) => {
          steps.push(`nutrition facts read for ${clientId}`);

          return nutritionFacts;
        },
      } as unknown as ReadClientNutritionFactsUseCase,
      saveClientEquipmentUseCase: {
        execute: async (command: unknown) => {
          savedEquipment.push(command);

          return { status: "invalid", problems: { equipment: "exclusive" } };
        },
      } as unknown as SaveClientEquipmentUseCase,
      unitOfWork: recordingUnitOfWork,
    }),
    savedEquipment,
    steps,
    stored,
  };
}

describe("ClientCoachingFacadeAdapter.coachingOf", () => {
  it("answers whether her answers are approved, her facts and the options, and nothing of who she is or where her coaching stands", async () => {
    // arrange
    const { clientCoachingFacadeAdapter } = clientCoachingFacadeAdapterOver(
      ClientCoaching.of({
        clientId: "client-1",
        answersApprovedAt: SEEDED_AT,
        profile: PROFILE,
      }),
    );

    // act
    const dto = await clientCoachingFacadeAdapter.coachingOf("client-1");

    // assert
    expect(dto).toEqual({
      clientId: "client-1",
      answersApproved: true,
      coachingFacts: {
        primaryGoal: "Build muscle",
        level: "beginner",
        trainingDays: 3,
        sessionMinutes: 45,
        equipment: ["Dumbbells"],
        trainingPlace: "Home",
        limitations: "Left knee, no deep lunges",
      },
      equipmentOptions: expect.arrayContaining([
        { equipment: "Dumbbells", exclusive: false },
        { equipment: "Bodyweight only", exclusive: true },
      ]),
      primaryGoalOptions: expect.arrayContaining(["Build muscle"]),
    });
    expect(dto.equipmentOptions).toHaveLength(7);
    expect(dto.primaryGoalOptions).toHaveLength(6);
  });

  it("answers unapproved answers without facts for a client it holds nothing for", async () => {
    // arrange
    const { clientCoachingFacadeAdapter } = clientCoachingFacadeAdapterOver(
      ClientCoaching.of({
        clientId: "client-9",
        answersApprovedAt: null,
        profile: null,
      }),
    );

    // act
    const dto = await clientCoachingFacadeAdapter.coachingOf("client-9");

    // assert
    expect(dto).toMatchObject({
      clientId: "client-9",
      answersApproved: false,
      coachingFacts: null,
    });
  });
});

describe("ClientCoachingFacadeAdapter.nutritionFactsOf", () => {
  it("answers her weight, height, activity level, health flags and meal habits inside one unit of work", async () => {
    // arrange
    const { clientCoachingFacadeAdapter, steps } =
      clientCoachingFacadeAdapterOver(
        ClientCoaching.of({
          clientId: "client-1",
          answersApprovedAt: SEEDED_AT,
          profile: PROFILE,
        }),
      );

    // act
    const dto = await clientCoachingFacadeAdapter.nutritionFactsOf("client-1");

    // assert
    expect(dto).toEqual(NUTRITION_FACTS);
    expect(steps).toEqual([
      "unit of work opened",
      "nutrition facts read for client-1",
      "unit of work closed",
    ]);
  });

  it("answers nothing else from her answers", async () => {
    // arrange
    const { clientCoachingFacadeAdapter } = clientCoachingFacadeAdapterOver(
      ClientCoaching.of({
        clientId: "client-1",
        answersApprovedAt: SEEDED_AT,
        profile: PROFILE,
      }),
      {
        ...NUTRITION_FACTS,
        dietaryRestrictions: "None",
        mealHabits: { ...NUTRITION_FACTS.mealHabits, energyDips: "Yes" },
      },
    );

    // act
    const dto = await clientCoachingFacadeAdapter.nutritionFactsOf("client-1");

    // assert
    expect(dto).toEqual(NUTRITION_FACTS);
  });

  it("answers no meal habits when she has none", async () => {
    // arrange
    const { clientCoachingFacadeAdapter } = clientCoachingFacadeAdapterOver(
      ClientCoaching.of({
        clientId: "client-1",
        answersApprovedAt: null,
        profile: PROFILE,
      }),
      { ...NUTRITION_FACTS, mealHabits: null },
    );

    // act
    const dto = await clientCoachingFacadeAdapter.nutritionFactsOf("client-1");

    // assert
    expect(dto.mealHabits).toBeNull();
  });
});

describe("ClientCoachingFacadeAdapter.cycleFactsOf", () => {
  it("answers only her cycle mode, last period and cycle length, inside one unit of work", async () => {
    // arrange
    const { clientCoachingFacadeAdapter, steps } =
      clientCoachingFacadeAdapterOver(
        ClientCoaching.of({
          clientId: "client-1",
          answersApprovedAt: SEEDED_AT,
          profile: PROFILE,
        }),
      );

    // act
    const dto = await clientCoachingFacadeAdapter.cycleFactsOf("client-1");

    // assert
    expect(dto).toEqual(CYCLE_FACTS);
    expect(steps).toEqual([
      "unit of work opened",
      "cycle facts read for client-1",
      "unit of work closed",
    ]);
  });
});

describe("ClientCoachingFacadeAdapter.allergensOf", () => {
  it("answers her listed allergens and her own words apart, inside one unit of work", async () => {
    // arrange
    const { clientCoachingFacadeAdapter, steps, stored } =
      clientCoachingFacadeAdapterOver(
        ClientCoaching.of({
          clientId: "client-1",
          answersApprovedAt: SEEDED_AT,
          profile: PROFILE,
        }),
      );
    stored.profile = profileWithAllergens({
      known: ["milk", "tree-nuts"],
      inOwnWords: ["kiwi"],
    });

    // act
    const dto = await clientCoachingFacadeAdapter.allergensOf("client-1");

    // assert
    expect(dto).toEqual({
      clientId: "client-1",
      status: "recorded",
      known: ["milk", "tree-nuts"],
      inOwnWords: ["kiwi"],
    });
    expect(steps).toEqual([
      "unit of work opened",
      "profile read for client-1",
      "unit of work closed",
    ]);
  });

  it("answers what her profile holds now, not what it held before", async () => {
    // arrange
    const { clientCoachingFacadeAdapter, stored } =
      clientCoachingFacadeAdapterOver(
        ClientCoaching.of({
          clientId: "client-1",
          answersApprovedAt: SEEDED_AT,
          profile: PROFILE,
        }),
      );
    const before = await clientCoachingFacadeAdapter.allergensOf("client-1");
    stored.profile = profileWithAllergens({ known: [], inOwnWords: [] });

    // act
    const after = await clientCoachingFacadeAdapter.allergensOf("client-1");

    // assert
    expect(before).toEqual({ clientId: "client-1", status: "not-asked" });
    expect(after).toEqual({ clientId: "client-1", status: "none" });
  });
});

describe("ClientCoachingFacadeAdapter.saveEquipment", () => {
  it("hands her equipment to the use case and answers only its status", async () => {
    // arrange
    const { clientCoachingFacadeAdapter, savedEquipment } =
      clientCoachingFacadeAdapterOver(
        ClientCoaching.of({
          clientId: "client-1",
          answersApprovedAt: null,
          profile: null,
        }),
      );

    // act
    const outcome = await clientCoachingFacadeAdapter.saveEquipment({
      clientId: "client-1",
      equipment: ["Full gym"],
    });

    // assert
    expect(outcome).toEqual({ status: "invalid" });
    expect(savedEquipment).toEqual([
      { clientId: "client-1", equipment: ["Full gym"] },
    ]);
  });
});
