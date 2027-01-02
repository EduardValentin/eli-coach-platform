import { describe, expect, it } from "vitest";

import { NO_CALORIE_CHANGES } from "./cycle-phase-targets";
import { DailyTargetsCalculation, type DailyTargets } from "./daily-targets";
import type { MealPlan } from "./meal-plan";
import type {
  ExerciseRow,
  PlannedSet,
  ProgramContent,
  Session,
} from "./program-content";
import type { ProgramSetupValues } from "./program-setup";
import { ProgramSuggestions } from "./program-suggestions";
import { ProgramVersion } from "./program-version";

const NOW = new Date("2026-11-20T09:00:00.000Z");

const SETUP: ProgramSetupValues = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Dumbbells"],
};

function suggestedContent(): ProgramContent {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent(SETUP);
}

function plannedSet(id: string, kind: PlannedSet["kind"]): PlannedSet {
  return { id, kind, start: { reps: { min: 8, max: 10 }, rir: 2 } };
}

function row(exerciseId: string): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "A",
    startSets: [plannedSet("set-1", "working")],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function withRows(session: Session, rows: ExerciseRow[]): Session {
  return { ...session, rows };
}

function firstBlockWithSessions(
  content: ProgramContent,
  change: (sessions: Session[]) => Session[],
): ProgramContent {
  const [first, ...others] = content.plan.blocks;

  return {
    ...content,
    plan: {
      blocks: [{ ...first, sessions: change(first.sessions) }, ...others],
    },
  };
}

describe("ProgramVersion summary", () => {
  it("lists each block with its type, weeks and filled sessions, and counts every session without exercises as still missing", () => {
    // arrange
    const version = ProgramVersion.firstDraft({
      content: suggestedContent(),
      guideTexts: {},
      at: NOW,
    });

    // act
    const summary = version.summary();

    // assert
    expect(summary).toEqual({
      versionNumber: 1,
      blocks: [
        { type: "foundation", weeks: 4, filledSessions: 0, sessions: 3 },
        { type: "hypertrophy", weeks: 6, filledSessions: 0, sessions: 3 },
        { type: "deload", weeks: 1, filledSessions: 0, sessions: 3 },
      ],
      stillMissing: [{ kind: "sessions-without-exercises", count: 9 }],
    });
  });

  it("counts sessions with at least one chosen exercise", () => {
    // arrange
    const content = firstBlockWithSessions(
      suggestedContent(),
      ([first, ...rest]) => [withRows(first, [row("squat")]), ...rest],
    );

    // act
    const summary = ProgramVersion.firstDraft({
      content,
      guideTexts: {},
      at: NOW,
    }).summary();

    // assert
    expect(summary.blocks[0].filledSessions).toBe(1);
    expect(summary.stillMissing).toEqual([
      { kind: "sessions-without-exercises", count: 8 },
    ]);
  });

  it("needs at least one row with a chosen exercise for a session to count", () => {
    // arrange
    const content = firstBlockWithSessions(
      suggestedContent(),
      ([first, second, third]) => [
        withRows(first, []),
        withRows(second, [row("")]),
        withRows(third, [row(""), row("bench-press")]),
      ],
    );

    // act
    const summary = ProgramVersion.firstDraft({
      content,
      guideTexts: {},
      at: NOW,
    }).summary();

    // assert
    expect(summary.blocks[0].filledSessions).toBe(1);
  });

  it("is ready when every session holds an exercise", () => {
    // arrange
    const suggested = suggestedContent();
    const content: ProgramContent = {
      ...suggested,
      plan: {
        blocks: suggested.plan.blocks.map((block) => ({
          ...block,
          sessions: block.sessions.map((session) =>
            withRows(session, [row("squat")]),
          ),
        })),
      },
    };

    // act
    const summary = ProgramVersion.firstDraft({
      content,
      guideTexts: {},
      at: NOW,
    }).summary();

    // assert
    expect(summary.stillMissing).toEqual([]);
  });
});

describe("ProgramVersion.firstDraft", () => {
  it("is version 1, a draft, created and updated now and not yet published", () => {
    // arrange
    const content = suggestedContent();

    // act
    const version = ProgramVersion.firstDraft({
      content,
      guideTexts: {},
      at: NOW,
    });

    // assert
    expect(version.toSnapshot()).toEqual({
      number: 1,
      status: "draft",
      content,
      guideTexts: {},
      changeNote: "",
      createdAt: NOW,
      updatedAt: NOW,
      publishedAt: null,
    });
  });
});

describe("ProgramVersion.nextDraft", () => {
  it("is a draft of the given number, created and updated now and not yet published", () => {
    // arrange
    const content = suggestedContent();

    // act
    const version = ProgramVersion.nextDraft({
      number: 2,
      content,
      guideTexts: {},
      at: NOW,
    });

    // assert
    expect(version.toSnapshot()).toEqual({
      number: 2,
      status: "draft",
      content,
      guideTexts: {},
      changeNote: "",
      createdAt: NOW,
      updatedAt: NOW,
      publishedAt: null,
    });
    expect([version.isDraft, version.isPublished]).toEqual([true, false]);
  });
});

describe("ProgramVersion asSuperseded", () => {
  it("supersedes a published version and keeps its content and publish time", () => {
    // arrange
    const published = ProgramVersion.reconstitute({
      number: 1,
      status: "published",
      content: suggestedContent(),
      guideTexts: {},
      changeNote: "",
      createdAt: NOW,
      updatedAt: NOW,
      publishedAt: NOW,
    });

    // act
    const superseded = published.asSuperseded();

    // assert
    expect(published.isPublished).toBe(true);
    expect(superseded.toSnapshot()).toEqual({
      ...published.toSnapshot(),
      status: "superseded",
    });
    expect(superseded.isPublished).toBe(false);
  });
});

function withFirstSession(change: (session: Session) => Session) {
  return firstBlockWithSessions(suggestedContent(), ([first, ...rest]) => [
    change(first),
    ...rest,
  ]);
}

function placed(
  exerciseId: string,
  placement: Partial<ExerciseRow>,
): ExerciseRow {
  return { ...row(exerciseId), ...placement };
}

describe("ProgramVersion.isWellFormed", () => {
  it("accepts a session with one main lift, one secondary, an accessory superset, two substitutions and four warm-up exercises", () => {
    // arrange
    const content = withFirstSession((session) => ({
      ...session,
      warmUp: {
        items: ["hips", "ankles", "cat-cow", "thoracic"].map((id) => ({
          id,
          exerciseId: id,
          sets: 1,
          seconds: 45,
        })),
      },
      coolDown: {
        enabled: false,
        items: [{ id: "c1", exerciseId: "pigeon", seconds: 30 }],
      },
      rows: [
        placed("squat", { slot: "A", substitutions: ["goblet", "leg-press"] }),
        placed("hinge", { slot: "B" }),
        placed("press", { slot: "C", supersetGroup: "g" }),
        placed("row", { slot: "C", supersetGroup: "g" }),
        placed("plank", { slot: "D", supersetGroup: "h" }),
      ],
    }));

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(true);
  });

  it("refuses two exercises in the main lift or the secondary", () => {
    // arrange
    const twoMainLifts = withFirstSession((session) => ({
      ...session,
      rows: [placed("squat", { slot: "A" }), placed("hinge", { slot: "A" })],
    }));
    const twoSecondaries = withFirstSession((session) => ({
      ...session,
      rows: [placed("lunge", { slot: "B" }), placed("hinge", { slot: "B" })],
    }));

    // act
    const answers = [twoMainLifts, twoSecondaries].map((content) =>
      ProgramVersion.isWellFormed(content),
    );

    // assert
    expect(answers).toEqual([false, false]);
  });

  it("refuses a superset outside the accessories and the core", () => {
    // arrange
    const content = withFirstSession((session) => ({
      ...session,
      rows: [placed("squat", { slot: "A", supersetGroup: "g" })],
    }));

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(false);
  });

  it("refuses more than two substitutions, or the row's own exercise as one", () => {
    // arrange
    const three = withFirstSession((session) => ({
      ...session,
      rows: [placed("squat", { substitutions: ["a", "b", "c"] })],
    }));
    const itself = withFirstSession((session) => ({
      ...session,
      rows: [placed("squat", { substitutions: ["squat"] })],
    }));

    // act
    const answers = [three, itself].map((content) =>
      ProgramVersion.isWellFormed(content),
    );

    // assert
    expect(answers).toEqual([false, false]);
  });

  it("refuses more than four warm-up exercises, or one exercise twice in the warm-up or the cool-down", () => {
    // arrange
    const fiveWarmUps = withFirstSession((session) => ({
      ...session,
      warmUp: {
        items: ["a", "b", "c", "d", "e"].map((id) => ({
          id,
          exerciseId: id,
          sets: 1,
          seconds: 45,
        })),
      },
    }));
    const warmUpTwice = withFirstSession((session) => ({
      ...session,
      warmUp: {
        items: ["w1", "w2"].map((id) => ({
          id,
          exerciseId: "hips",
          sets: 1,
          seconds: 45,
        })),
      },
    }));
    const coolDownTwice = withFirstSession((session) => ({
      ...session,
      coolDown: {
        enabled: true,
        items: ["c1", "c2"].map((id) => ({
          id,
          exerciseId: "pigeon",
          seconds: 30,
        })),
      },
    }));

    // act
    const answers = [fiveWarmUps, warmUpTwice, coolDownTwice].map((content) =>
      ProgramVersion.isWellFormed(content),
    );

    // assert
    expect(answers).toEqual([false, false, false]);
  });

  it("is not well formed when a week of a row has no working set", () => {
    // arrange
    const content = withFirstSession((session) => ({
      ...session,
      rows: [
        placed("squat", {
          startSets: [
            plannedSet("warm-up-1", "warm-up"),
            plannedSet("set-1", "working"),
            plannedSet("set-2", "working"),
          ],
          weekChanges: { 3: { removed: ["set-1", "set-2"] } },
        }),
      ],
    }));

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(false);
  });

  it("is well formed with weekly changes the builder writes", () => {
    // arrange
    const content = withFirstSession((session) => ({
      ...session,
      rows: [
        placed("squat", {
          startSets: [
            plannedSet("warm-up-1", "warm-up"),
            plannedSet("set-1", "working"),
            plannedSet("set-2", "working"),
          ],
          weekChanges: {
            1: { typed: { "set-1": { weightKg: 60 } } },
            3: {
              typed: { "set-2": { reps: { min: 6, max: 8 }, rir: 1 } },
              added: [plannedSet("added-1", "working")],
              removed: ["set-1"],
              switched: ["warm-up-1"],
            },
          },
        }),
      ],
    }));

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(true);
  });
});

describe("ProgramVersion.isWellFormed nutrition", () => {
  function targetsAtTenBelow(): DailyTargets {
    const calculation = new DailyTargetsCalculation({
      weightKg: 70.6,
      heightCm: 180,
      ageYears: 34,
      gender: "female",
      activityLevel: "Active",
    });

    return calculation.withAdjustment(calculation.shown(undefined), -10);
  }

  function targetsFromAnOwnFormula(): DailyTargets {
    const calculation = new DailyTargetsCalculation({
      weightKg: 70.6,
      heightCm: 180,
      ageYears: 34,
      gender: "female",
      activityLevel: null,
    });

    return calculation.withOwnFormula(calculation.shown(undefined), {
      formulaId: "5f0c7a52-6a3e-4c55-9f0b-0f5f0c1f7a11",
      name: "Strength clients",
      weightMultiplier: 10,
      heightMultiplier: 6,
      ageMultiplier: -4,
      constant: 50,
    });
  }

  function threeMeals(): MealPlan {
    return {
      meals: [
        { id: "meal-1", name: "Breakfast", time: "08:00" },
        { id: "meal-2", name: "Lunch", time: "12:30" },
        { id: "meal-3", name: "Dinner", time: "19:30" },
      ],
    };
  }

  it("is well formed with daily targets that add up", () => {
    // arrange
    const content: ProgramContent = {
      ...suggestedContent(),
      nutrition: { dailyTargets: targetsAtTenBelow() },
    };

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(true);
  });

  it("is not well formed when the daily calories are not what the maintenance and the percentage give", () => {
    // arrange
    const content: ProgramContent = {
      ...suggestedContent(),
      nutrition: {
        dailyTargets: { ...targetsAtTenBelow(), dailyCalories: 2094 },
      },
    };

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(false);
  });

  it.each<[string, ProgramContent["nutrition"]]>([
    ["the meals of the day and no daily targets", { mealPlan: threeMeals() }],
    [
      "the meals of the day beside daily targets",
      { dailyTargets: targetsAtTenBelow(), mealPlan: threeMeals() },
    ],
    [
      "daily targets worked out from an own formula",
      { dailyTargets: targetsFromAnOwnFormula() },
    ],
    ["a nutrition part that holds nothing yet", {}],
    [
      "calories by cycle phase and no daily targets",
      {
        cyclePhases: { calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 } },
      },
    ],
    [
      "a dismissed weight beside daily targets",
      {
        dailyTargets: targetsAtTenBelow(),
        dismissedWeight: {
          weightKg: 68.1,
          recordedAt: "2026-12-27T08:00:00.000Z",
        },
      },
    ],
    [
      "the calories the week was last fitted to beside daily targets",
      { dailyTargets: targetsAtTenBelow(), refitFromCalories: 2160 },
    ],
    [
      "the most daily calories as the calories the week was last fitted to",
      { dailyTargets: targetsAtTenBelow(), refitFromCalories: 9999 },
    ],
  ])("is well formed with %s", (_case, nutrition) => {
    // arrange
    const content: ProgramContent = { ...suggestedContent(), nutrition };

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, ProgramContent["nutrition"]]>([
    [
      "two meals at one time",
      {
        mealPlan: {
          meals: [
            { id: "meal-1", name: "Lunch", time: "12:30" },
            { id: "meal-2", name: "Snack", time: "12:30" },
          ],
        },
      },
    ],
    [
      "a filled meal that holds no items",
      {
        mealPlan: {
          ...threeMeals(),
          filledMeals: [{ day: "mon", mealId: "meal-1", items: [] }],
        },
      },
    ],
    [
      "meals that break a rule beside daily targets that add up",
      { dailyTargets: targetsAtTenBelow(), mealPlan: { meals: [] } },
    ],
    [
      "a resting rate one off what its own formula gives",
      {
        dailyTargets: { ...targetsFromAnOwnFormula(), restingRateKcal: 1701 },
      },
    ],
    [
      "daily targets that do not add up beside well formed meals",
      {
        dailyTargets: { ...targetsAtTenBelow(), dailyCalories: 2094 },
        mealPlan: threeMeals(),
      },
    ],
    [
      "a fractional change in a cycle phase beside daily targets that add up",
      {
        dailyTargets: targetsAtTenBelow(),
        cyclePhases: { calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 1.5 } },
      },
    ],
    [
      "a dismissed weight of 0 beside daily targets that add up",
      {
        dailyTargets: targetsAtTenBelow(),
        dismissedWeight: {
          weightKg: 0,
          recordedAt: "2026-12-27T08:00:00.000Z",
        },
      },
    ],
    [
      "a dismissed weight whose date is none",
      {
        dailyTargets: targetsAtTenBelow(),
        dismissedWeight: { weightKg: 68.1, recordedAt: "yesterday" },
      },
    ],
    [
      "a week last fitted to 0 kcal beside daily targets that add up",
      { dailyTargets: targetsAtTenBelow(), refitFromCalories: 0 },
    ],
    [
      "a week last fitted to more than the most daily calories",
      { dailyTargets: targetsAtTenBelow(), refitFromCalories: 10000 },
    ],
    [
      "a week last fitted to a fraction of a calorie",
      { dailyTargets: targetsAtTenBelow(), refitFromCalories: 2124.5 },
    ],
  ])("is not well formed with %s", (_case, nutrition) => {
    // arrange
    const content: ProgramContent = { ...suggestedContent(), nutrition };

    // act
    const wellFormed = ProgramVersion.isWellFormed(content);

    // assert
    expect(wellFormed).toBe(false);
  });
});

describe("ProgramVersion.nextDraft change note", () => {
  it("starts with an empty change note whatever the version number", () => {
    // arrange
    const content = suggestedContent();

    // act
    const version = ProgramVersion.nextDraft({
      number: 3,
      content,
      guideTexts: { warmUp: "Mine" },
      at: NOW,
    });

    // assert
    expect(version.toSnapshot()).toMatchObject({
      guideTexts: { warmUp: "Mine" },
      changeNote: "",
    });
  });
});

describe("ProgramVersion.withChanges", () => {
  it("replaces the content, the guide texts, the change note and when it was last saved", () => {
    // arrange
    const first = ProgramVersion.firstDraft({
      content: suggestedContent(),
      guideTexts: {},
      at: NOW,
    });
    const content = { ...suggestedContent(), nutritionNotes: "Eat well" };
    const later = new Date("2026-11-21T10:30:00.000Z");

    // act
    const changed = first.withChanges(
      { content, guideTexts: { warmUp: "Mine" }, changeNote: "Why" },
      later,
    );

    // assert
    expect(changed.toSnapshot()).toEqual({
      number: 1,
      status: "draft",
      content,
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
      createdAt: NOW,
      updatedAt: later,
      publishedAt: null,
    });
  });
});
