import { describe, expect, it } from "vitest";

import {
  VersionNutritionReading,
  WEEKDAYS,
  type Block,
  type LibraryExercise,
  type ProgramContent,
  type Session,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { programContentSchema } from "~/bounded-contexts/programs/training-programs/public/program-content-schema";

import { APPLE, BANANA, RICE_PILAF, SKYR_BOWL } from "./nutrition-library";
import {
  withCardioDaysRested,
  withEveryBlockFilled,
  withFirstBlockFilled,
  withNutrition,
  withSessionHeld,
} from "./program-seed";

function emptySession(name: string): Session {
  return {
    id: `session-${name}`,
    originId: `origin-${name}`,
    name,
    warmUp: { items: [] },
    coolDown: { enabled: false, items: [] },
    rows: [],
  };
}

function cardioSession(id: string) {
  return { id, originId: id, name: "Cardio", segments: [] };
}

const FIRST_BLOCK: Block = {
  id: "block-1",
  originId: "block-1",
  type: "foundation",
  weeks: 4,
  trainingDays: 3,
  calibrationWeek: false,
  introText: "",
  clientNote: "",
  split: { shape: "full-body", name: "Full Body", text: "" },
  targetMinutes: 60,
  calendar: {
    mon: { kind: "session", sessionId: "session-Full Body A" },
    tue: { kind: "cardio", cardioId: "cardio-1" },
    wed: { kind: "session", sessionId: "session-Full Body B" },
    thu: { kind: "cardio", cardioId: "cardio-2" },
    fri: { kind: "session", sessionId: "session-Full Body C" },
    sat: { kind: "rest" },
    sun: { kind: "rest" },
  },
  sessions: ["Full Body A", "Full Body B", "Full Body C"].map(emptySession),
  cardioSessions: [cardioSession("cardio-1"), cardioSession("cardio-2")],
  dailySteps: 6000,
  missedDayNote: "",
};

const content: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [FIRST_BLOCK] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

function squat(name: string): LibraryExercise {
  return {
    id: `id-${name.toLowerCase().replace(" ", "-")}`,
    name,
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: "squat",
    role: "main-compound",
    primaryMuscles: ["Quadriceps"],
    secondaryMuscles: [],
    equipment: ["Barbell"],
    tags: ["Strength"],
    cues: "",
    videoPath: null,
    archived: false,
  };
}

const library = ["Back squat", "Front squat", "Goblet squat"].map(squat);

describe("withFirstBlockFilled", () => {
  it("gives each first-block session its main lift in slot A", () => {
    // act
    const filled = withFirstBlockFilled(content, library);

    // assert
    const [block] = filled.plan.blocks;
    expect(
      block!.sessions.map(({ name, rows }) => [
        name,
        rows.map((row) => [row.slot, row.exerciseId]),
      ]),
    ).toEqual([
      ["Full Body A", [["A", "id-back-squat"]]],
      ["Full Body B", [["A", "id-front-squat"]]],
      ["Full Body C", [["A", "id-goblet-squat"]]],
    ]);
  });

  it("names the session a draft does not hold", () => {
    // arrange
    const withoutC = {
      ...content,
      plan: {
        blocks: [
          { ...FIRST_BLOCK, sessions: FIRST_BLOCK.sessions.slice(0, 2) },
        ],
      },
    };

    // act
    const filling = () => withFirstBlockFilled(withoutC, library);

    // assert
    expect(filling).toThrow('The draft has no session named "Full Body C".');
  });
});

describe("withSessionHeld", () => {
  it("holds the named session's rows on one custom rule and leaves the others on the double progression", () => {
    // arrange
    const filled = withFirstBlockFilled(content, library);

    // act
    const held = withSessionHeld(filled, "Full Body A");

    // assert
    const [block] = held.plan.blocks;
    expect(
      block!.sessions.map(({ name, rows }) => [
        name,
        rows.map((row) => row.progression.kind),
      ]),
    ).toEqual([
      ["Full Body A", ["custom"]],
      ["Full Body B", ["double"]],
      ["Full Body C", ["double"]],
    ]);
  });

  it("names the session a draft does not hold", () => {
    // act
    const holding = () => withSessionHeld(content, "Full Body D");

    // assert
    expect(holding).toThrow('The draft has no session named "Full Body D".');
  });
});

describe("withCardioDaysRested", () => {
  it("turns Tuesday and Thursday of the first block into rest days and drops their cardio sessions", () => {
    // act
    const rested = withCardioDaysRested(content);

    // assert
    const [block] = rested.plan.blocks;
    expect(block!.calendar.tue).toEqual({ kind: "rest" });
    expect(block!.calendar.thu).toEqual({ kind: "rest" });
    expect(block!.cardioSessions).toEqual([]);
  });
});

describe("withEveryBlockFilled", () => {
  it("gives every session of every block a main lift by its place and rests every cardio day", () => {
    // arrange
    const deload: Block = {
      ...FIRST_BLOCK,
      id: "block-2",
      originId: "block-2",
      type: "deload",
      weeks: 1,
      calendar: {
        ...FIRST_BLOCK.calendar,
        sat: { kind: "cardio", cardioId: "cardio-1" },
      },
      sessions: ["Deload A", "Deload B"].map(emptySession),
    };
    const twoBlocks = { ...content, plan: { blocks: [FIRST_BLOCK, deload] } };

    // act
    const filled = withEveryBlockFilled(twoBlocks, library);

    // assert
    expect(
      filled.plan.blocks.map((block) =>
        block.sessions.map(({ rows }) => rows.map((row) => row.exerciseId)),
      ),
    ).toEqual([
      [["id-back-squat"], ["id-front-squat"], ["id-goblet-squat"]],
      [["id-back-squat"], ["id-front-squat"]],
    ]);
    for (const block of filled.plan.blocks) {
      expect(
        Object.values(block.calendar).filter(({ kind }) => kind === "cardio"),
      ).toEqual([]);
    }
  });
});

describe("withNutrition", () => {
  const meals = {
    breakfast: [SKYR_BOWL, BANANA],
    lunch: [RICE_PILAF, APPLE],
  };
  const ids = {
    foods: new Map(
      ["Skyr", "Oats", "Rice", "Banana", "Apple"].map((name) => [
        name,
        `id-${name}`,
      ]),
    ),
    recipes: new Map(
      ["Skyr bowl", "Rice pilaf"].map((name) => [name, `id-${name}`]),
    ),
  };

  it("gives every weekday the same Breakfast and Lunch, leaves Dinner empty and keeps to the saved shape", () => {
    // act
    const filled = withNutrition(content, meals, ids);

    // assert
    expect(programContentSchema.safeParse(filled).success).toBe(true);
    expect(
      filled.nutrition?.mealPlan?.meals.map(({ time, name }) => [time, name]),
    ).toEqual([
      ["08:00", "Breakfast"],
      ["12:30", "Lunch"],
      ["19:30", "Dinner"],
    ]);
    const reading = VersionNutritionReading.of(filled);
    for (const day of WEEKDAYS) {
      expect(
        reading?.mealWeek[day].map(({ name, items }) => [
          name,
          items.map((item) => [item.kind, item.name]),
        ]),
      ).toEqual([
        [
          "Breakfast",
          [
            ["recipe", "Skyr bowl"],
            ["food", "Banana"],
          ],
        ],
        [
          "Lunch",
          [
            ["recipe", "Rice pilaf"],
            ["food", "Apple"],
          ],
        ],
      ]);
    }
  });

  it("raises the daily calories in the luteal phase only", () => {
    // act
    const reading = VersionNutritionReading.of(
      withNutrition(content, meals, ids),
    );

    // assert
    expect(reading?.phaseCalorieChanges).toEqual({
      menstrual: 0,
      follicular: 0,
      ovulatory: 0,
      luteal: 200,
    });
  });

  it("gives a recipe its sample alternatives, outside the meal's total", () => {
    // arrange
    const withAlternative = {
      ...meals,
      breakfast: [{ ...SKYR_BOWL, alternatives: [RICE_PILAF] }, BANANA],
    };

    // act
    const filled = withNutrition(content, withAlternative, ids);

    // assert
    expect(programContentSchema.safeParse(filled).success).toBe(true);
    const everyAlternative = new Set(
      (filled.nutrition?.mealPlan?.filledMeals ?? []).flatMap(({ items }) =>
        items.flatMap((item) =>
          item.kind === "recipe"
            ? (item.alternatives ?? []).map(({ id }) => id)
            : [],
        ),
      ),
    );
    const [breakfast] = VersionNutritionReading.of(filled, everyAlternative)!
      .mealWeek.mon;
    const [plain] = VersionNutritionReading.of(
      withNutrition(content, meals, ids),
    )!.mealWeek.mon;
    expect(breakfast!.items[0]).toMatchObject({
      name: "Skyr bowl",
      alternatives: [{ name: "Rice pilaf" }],
    });
    expect(breakfast!.calories).toBe(plain!.calories);
  });

  it("names the food the library does not hold", () => {
    // arrange
    const withoutRice = {
      ...ids,
      foods: new Map([...ids.foods].filter(([name]) => name !== "Rice")),
    };

    // act
    const filling = () => withNutrition(content, meals, withoutRice);

    // assert
    expect(filling).toThrow('The library has no "Rice".');
  });
});
