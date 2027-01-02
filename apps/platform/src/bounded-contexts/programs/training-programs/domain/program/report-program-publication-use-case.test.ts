import { describe, expect, it } from "vitest";

import type { FoodAllergensQuestion } from "./food-allergens-port";
import type { LibraryExercise } from "./library-exercise";
import type { PlacedFood } from "./meal-filling";
import type { ClientAllergens } from "./client-allergens-port";
import type { FoodAllergens } from "./nutrition-warnings";
import type { ProgramContent, Session } from "./program-content";
import type { PublishedWithWarnings } from "./program-incidents-port";
import { ProgramSuggestions } from "./program-suggestions";
import { ReportProgramPublicationUseCase } from "./report-program-publication-use-case";

const CLIENT_ID = "client-1";
const COACH_ID = "coach-account-1";

function suggestedContent(): ProgramContent {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    level: "beginner",
    trainingDays: 3,
    sessionMinutes: 60,
    language: "en",
    dailySteps: 6000,
    splitShape: "full-body",
  });
}

/** The beginner plan with every day a rest day, so no day of it is empty. */
function publishableContent(): ProgramContent {
  const suggested = suggestedContent();

  return {
    ...suggested,
    plan: {
      blocks: suggested.plan.blocks.map((block) => ({
        ...block,
        calendar: Object.fromEntries(
          Object.keys(block.calendar).map((weekday) => [
            weekday,
            { kind: "rest" },
          ]),
        ) as typeof block.calendar,
      })),
    },
  };
}

/** Over its target only when timed as the library says: a lunge works each side in turn. */
const LONG_LUNGES: Session = {
  id: "session-1",
  originId: "session-1",
  name: "Full body A",
  warmUp: { items: [] },
  coolDown: { enabled: false, items: [] },
  rows: [
    {
      id: "row-1",
      exerciseId: "lunge",
      slot: "A",
      startSets: Array.from({ length: 20 }, (_, index) => ({
        id: `set-${index}`,
        kind: "working" as const,
        start: { reps: { min: 10, max: 10 }, rir: 2 },
      })),
      restSeconds: 60,
      lastSetTechnique: "none",
      substitutions: [],
      progression: { kind: "double" },
      cues: "",
      touched: [],
    },
  ],
};

const LUNGE: LibraryExercise = {
  id: "lunge",
  name: "Lunge",
  type: "resistance",
  unit: "reps",
  perSide: true,
  pattern: null,
  role: null,
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: [],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};

const ALLERGIC_TO_SESAME: ClientAllergens = {
  status: "recorded",
  known: ["sesame"],
  inOwnWords: [],
};

function placedFood(id: string, foodId: string): PlacedFood {
  return {
    id,
    kind: "food",
    foodId,
    name: foodId,
    icon: "other",
    grams: 100,
    per100g: { kcal: 100, protein: 0, carb: 0, fat: 0 },
  };
}

/** One session over its target, 11 of 14 meals empty, Monday finished off its target and tahini in two meals. */
function contentWithWarnings(): ProgramContent {
  const content = publishableContent();
  const [foundation, ...later] = content.plan.blocks;

  return {
    ...content,
    plan: {
      blocks: [
        {
          ...foundation,
          targetMinutes: 30,
          sessions: [LONG_LUNGES],
          calendar: {
            ...foundation.calendar,
            mon: { kind: "session", sessionId: LONG_LUNGES.id },
          },
        },
        ...later,
      ],
    },
    nutrition: {
      dailyTargets: {
        facts: { weightKg: null, heightCm: null, ageYears: 34 },
        formulaVersion: null,
        restingRateKcal: null,
        activityLevel: null,
        maintenanceKcal: null,
        adjustmentPercent: null,
        dailyCalories: 2000,
        macroShares: { protein: 30, carbs: 40, fat: 30 },
      },
      mealPlan: {
        meals: [
          { id: "breakfast", name: "Breakfast", time: "08:00" },
          { id: "lunch", name: "Lunch", time: "12:30" },
        ],
        filledMeals: [
          {
            day: "mon",
            mealId: "breakfast",
            items: [placedFood("mon-1", "tahini")],
          },
          {
            day: "mon",
            mealId: "lunch",
            items: [placedFood("mon-2", "yogurt")],
          },
          {
            day: "tue",
            mealId: "breakfast",
            items: [placedFood("tue-1", "tahini")],
          },
        ],
      },
    },
  };
}

function reporting({
  foodAllergens = async () => ({ tahini: ["sesame"], yogurt: [] }),
}: { foodAllergens?: () => Promise<FoodAllergens> } = {}) {
  const publicationsReported: PublishedWithWarnings[] = [];
  const uncountedWarnings: unknown[] = [];
  const clientsAskedAbout: string[] = [];
  const foodsAskedAbout: FoodAllergensQuestion[] = [];
  const reportProgramPublicationUseCase = new ReportProgramPublicationUseCase({
    clientAllergensPort: {
      allergensOf: async (clientId) => {
        clientsAskedAbout.push(clientId);

        return ALLERGIC_TO_SESAME;
      },
    },
    foodAllergensPort: {
      allergensOf: async (question) => {
        foodsAskedAbout.push(question);

        return foodAllergens();
      },
    },
    libraryExercisesPort: {
      listFor: async (coachAccountId) =>
        coachAccountId === COACH_ID ? [LUNGE] : [],
    },
    programIncidentsPort: {
      programPublished: (publication) => {
        publicationsReported.push(publication);
      },
      publicationWarningsNotCounted: (incident) => {
        uncountedWarnings.push(incident);
      },
    },
  });

  return {
    reportProgramPublicationUseCase,
    publicationsReported,
    uncountedWarnings,
    clientsAskedAbout,
    foodsAskedAbout,
  };
}

function versionOneWith(content: ProgramContent) {
  return {
    clientId: CLIENT_ID,
    coachAccountId: COACH_ID,
    versionNumber: 1,
    level: "beginner" as const,
    content,
  };
}

describe("ReportProgramPublicationUseCase", () => {
  it("reports how many warnings of each kind the publication carried, asking for the allergens once", async () => {
    // arrange
    const { reportProgramPublicationUseCase, ...reported } = reporting();

    // act
    await reportProgramPublicationUseCase.execute(
      versionOneWith(contentWithWarnings()),
    );

    // assert
    expect(reported.publicationsReported).toEqual([
      {
        clientId: CLIENT_ID,
        versionNumber: 1,
        warningCounts: {
          "session-over-target": 1,
          "empty-meals": 1,
          "day-off-target": 1,
          "allergen-in-food": 2,
        },
      },
    ]);
    expect(reported.clientsAskedAbout).toEqual([CLIENT_ID]);
    expect(reported.foodsAskedAbout).toEqual([
      { coachAccountId: COACH_ID, foodIds: ["tahini", "yogurt"] },
    ]);
  });

  it("reports a publication without warnings with no counts", async () => {
    // arrange
    const { reportProgramPublicationUseCase, publicationsReported } =
      reporting();

    // act
    await reportProgramPublicationUseCase.execute(
      versionOneWith(publishableContent()),
    );

    // assert
    expect(publicationsReported).toEqual([
      { clientId: CLIENT_ID, versionNumber: 1, warningCounts: {} },
    ]);
  });

  it("reports only that the warnings were not counted when the allergens cannot be read", async () => {
    // arrange
    const failure = new Error("library down");
    const {
      reportProgramPublicationUseCase,
      publicationsReported,
      uncountedWarnings,
    } = reporting({ foodAllergens: () => Promise.reject(failure) });

    // act
    await reportProgramPublicationUseCase.execute(
      versionOneWith(publishableContent()),
    );

    // assert
    expect(publicationsReported).toEqual([]);
    expect(uncountedWarnings).toEqual([
      { clientId: CLIENT_ID, versionNumber: 1, error: failure },
    ]);
  });
});
