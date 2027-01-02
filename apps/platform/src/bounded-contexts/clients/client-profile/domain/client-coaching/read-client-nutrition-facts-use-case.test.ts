import { describe, expect, it } from "vitest";

import type {
  ClientOnboardingSourcePort,
  OnboardingAnswersByForm,
  OnboardingReviewsPort,
} from "../client-onboarding";
import { ClientProfile, type ClientProfilesPort } from "../client-profile";
import type {
  ClientMeasurementsSourcePort,
  MeasurementEntry,
} from "../measurement";

import { ReadClientNutritionFactsUseCase } from "./read-client-nutrition-facts-use-case";

const APPROVED_AT = new Date("2026-09-30T10:00:00.000Z");

const PROFILE = ClientProfile.reconstitute({
  clientId: "client-1",
  coaching: {
    heightCm: 168,
    trainingDays: 3,
    sessionMinutes: 45,
    equipment: ["Dumbbells"],
    trainingPlace: "Home",
    limitations: "",
    level: "beginner",
    primaryGoal: "Build muscle",
    goalWeightKg: null,
    activityLevel: "Lightly active",
    cycleMode: "adapted",
    dietaryRestrictions: "None",
    allergens: null,
  },
  coachNotes: null,
  coachingSeededAt: APPROVED_AT,
  progressPhotosConsentedAt: null,
  createdAt: APPROVED_AT,
  updatedAt: APPROVED_AT,
});

const MID_DECEMBER_ENTRY: MeasurementEntry = {
  recordedAt: new Date("2026-12-14T08:00:00.000Z"),
  weightKg: 72,
  waistCm: 78,
};

const LATE_DECEMBER_ENTRY: MeasurementEntry = {
  recordedAt: new Date("2026-12-27T08:00:00.000Z"),
  weightKg: 70.6,
  waistCm: 77,
};

const REPORTED_ANSWERS: OnboardingAnswersByForm = {
  "goal-availability": {},
  "safety-screening": {
    chronicConditionDiagnosed: "Yes",
    chronicConditionMedication: "Yes",
  },
  "cycle-context": {
    lifeStage: ["Postpartum (in the last 12 months)", "Breastfeeding"],
  },
  "nutrition-lifestyle": {
    mealsPerDay: "Three",
    snacksPerDay: "One",
    firstMeal: "7–9am",
    lastMeal: "6–8pm",
  },
  measurements: {},
};

const NO_FLAGS = {
  chronicCondition: false,
  chronicMedication: false,
  pregnant: false,
  postpartum: false,
  breastfeeding: false,
};

type StoredClient = {
  answers?: OnboardingAnswersByForm | null;
  approvedAt?: Date | null;
  measurements?: MeasurementEntry[];
  profile?: ClientProfile | null;
};

function readClientNutritionFactsUseCaseOver({
  answers = null,
  approvedAt = APPROVED_AT,
  measurements = [],
  profile = PROFILE,
}: StoredClient) {
  const onboardingReviewsPort: Pick<OnboardingReviewsPort, "findByClientId"> = {
    findByClientId: async () => ({
      openedAt: APPROVED_AT,
      approvedAt,
      requests: [],
    }),
  };
  const clientOnboardingSourcePort: ClientOnboardingSourcePort = {
    findByClientId: async () => ({
      draft: null,
      submission: answers && {
        answers,
        consents: {
          specialCategoryAt: APPROVED_AT,
          disclaimerAt: APPROVED_AT,
          progressPhotosAt: null,
        },
        submittedAt: APPROVED_AT,
      },
    }),
  };
  const clientProfilesPort: Pick<ClientProfilesPort, "findByClientId"> = {
    findByClientId: async () => profile,
  };
  const clientMeasurementsSourcePort: ClientMeasurementsSourcePort = {
    listByClientId: async () => measurements,
  };

  return new ReadClientNutritionFactsUseCase({
    onboardingReviewsPort,
    clientOnboardingSourcePort,
    clientProfilesPort,
    clientMeasurementsSourcePort,
  });
}

describe("ReadClientNutritionFactsUseCase", () => {
  it.each([
    ["oldest first", [MID_DECEMBER_ENTRY, LATE_DECEMBER_ENTRY]],
    ["newest first", [LATE_DECEMBER_ENTRY, MID_DECEMBER_ENTRY]],
  ])(
    "answers her latest measured weight and when it was recorded, not an earlier one, listed %s",
    async (_order, measurements) => {
      // arrange
      const readClientNutritionFactsUseCase =
        readClientNutritionFactsUseCaseOver({ measurements });

      // act
      const facts = await readClientNutritionFactsUseCase.execute("client-1");

      // assert
      expect(facts).toMatchObject({
        clientId: "client-1",
        weightKg: 70.6,
        weightRecordedAt: "2026-12-27T08:00:00.000Z",
        heightCm: 168,
        activityLevel: "Lightly active",
      });
    },
  );

  it("answers no weight or recording date without a measurement, and no height or activity level without a profile", async () => {
    // arrange
    const readClientNutritionFactsUseCase = readClientNutritionFactsUseCaseOver(
      { measurements: [], profile: null },
    );

    // act
    const facts = await readClientNutritionFactsUseCase.execute("client-1");

    // assert
    expect(facts).toMatchObject({
      weightKg: null,
      weightRecordedAt: null,
      heightCm: null,
      activityLevel: null,
    });
  });

  it("flags what she reported once her answers are approved", async () => {
    // arrange
    const readClientNutritionFactsUseCase = readClientNutritionFactsUseCaseOver(
      { answers: REPORTED_ANSWERS },
    );

    // act
    const facts = await readClientNutritionFactsUseCase.execute("client-1");

    // assert
    expect(facts.healthFlags).toEqual({
      chronicCondition: true,
      chronicMedication: true,
      pregnant: false,
      postpartum: true,
      breastfeeding: true,
    });
  });

  it("flags nothing while her answers are not approved", async () => {
    // arrange
    const readClientNutritionFactsUseCase = readClientNutritionFactsUseCaseOver(
      { answers: REPORTED_ANSWERS, approvedAt: null },
    );

    // act
    const facts = await readClientNutritionFactsUseCase.execute("client-1");

    // assert
    expect(facts.healthFlags).toEqual(NO_FLAGS);
  });

  it.each([
    [
      "no cycle answers",
      { ...REPORTED_ANSWERS, "safety-screening": {}, "cycle-context": {} },
    ],
    ["no submission", null],
  ])("flags nothing for a client with %s", async (_label, answers) => {
    // arrange
    const readClientNutritionFactsUseCase = readClientNutritionFactsUseCaseOver(
      { answers },
    );

    // act
    const facts = await readClientNutritionFactsUseCase.execute("client-1");

    // assert
    expect(facts.healthFlags).toEqual(NO_FLAGS);
  });

  it("answers her meal habits once her answers are approved", async () => {
    // arrange
    const readClientNutritionFactsUseCase = readClientNutritionFactsUseCaseOver(
      { answers: REPORTED_ANSWERS },
    );

    // act
    const facts = await readClientNutritionFactsUseCase.execute("client-1");

    // assert
    expect(facts.mealHabits).toEqual({
      mainMeals: 3,
      snacks: 1,
      firstMeal: "7-to-9",
      lastMeal: "18-to-20",
    });
  });

  it.each([
    [
      "while her answers are not approved",
      { answers: REPORTED_ANSWERS, approvedAt: null },
    ],
    ["without a submission", { answers: null }],
  ])("answers no meal habits %s", async (_label, storedClient) => {
    // arrange
    const readClientNutritionFactsUseCase =
      readClientNutritionFactsUseCaseOver(storedClient);

    // act
    const facts = await readClientNutritionFactsUseCase.execute("client-1");

    // assert
    expect(facts.mealHabits).toBeNull();
  });
});
