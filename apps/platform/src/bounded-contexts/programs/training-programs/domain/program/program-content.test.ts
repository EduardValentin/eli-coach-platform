import { describe, expect, it } from "vitest";

import { DailyTargetsCalculation } from "./daily-targets";
import {
  contentForClient,
  mapCalendar,
  type ProgramContent,
} from "./program-content";

const CONTENT: ProgramContent = {
  header: { title: "Spring", focus: "Strength", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "Eat with the family.",
  lifestyleNotes: "",
};

describe("mapCalendar", () => {
  it("builds a whole calendar from one entry per day", () => {
    // act
    const calendar = mapCalendar((day) =>
      day === "wed" ? { kind: "cardio", cardioId: "cardio" } : { kind: "rest" },
    );

    // assert
    expect(Object.keys(calendar)).toEqual([
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun",
    ]);
    expect(calendar.wed).toEqual({ kind: "cardio", cardioId: "cardio" });
    expect(calendar.mon).toEqual({ kind: "rest" });
  });
});

describe("contentForClient", () => {
  it("leaves the nutrition part out and keeps the rest, the nutrition notes included", () => {
    // arrange
    const dailyTargets = new DailyTargetsCalculation({
      weightKg: 70.6,
      heightCm: 180,
      ageYears: 34,
      gender: "female",
      activityLevel: "Active",
    }).shown(undefined);

    // act
    const forClient = contentForClient({
      ...CONTENT,
      nutrition: { dailyTargets },
    });

    // assert
    expect(forClient).toStrictEqual(CONTENT);
    expect(forClient).not.toHaveProperty("nutrition");
  });

  it("leaves the meals of the day out", () => {
    // act
    const forClient = contentForClient({
      ...CONTENT,
      nutrition: {
        mealPlan: { meals: [{ id: "meal-1", name: "Lunch", time: "12:30" }] },
      },
    });

    // assert
    expect(forClient).toStrictEqual(CONTENT);
    expect(forClient).not.toHaveProperty("nutrition");
  });

  it("answers a content without a nutrition part as it is", () => {
    // act
    const forClient = contentForClient(CONTENT);

    // assert
    expect(forClient).toStrictEqual(CONTENT);
  });
});
