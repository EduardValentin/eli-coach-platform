import { describe, expect, it } from "vitest";

import {
  MOST_ITEMS_IN_A_MEAL,
  type MealPlan,
  type PhaseExtra,
  type PlacedFood,
} from "./meal-filling";
import { MOST_EXTRAS_IN_A_PHASE, PhaseExtras } from "./phase-extras";

const YOGURT: PhaseExtra = {
  id: "yogurt",
  phase: "luteal",
  name: "Cocoa yogurt",
  time: "21:00",
  items: [],
};

function banana(id: string): PlacedFood {
  return {
    id,
    kind: "food",
    foodId: "food-banana",
    name: "Banana",
    icon: "banana",
    grams: 120,
    per100g: { kcal: 89, protein: 1.1, carb: 22.8, fat: 0.3 },
  };
}

function bananas(count: number): PlacedFood[] {
  return Array.from({ length: count }, (_, index) => banana(`item-${index}`));
}

function planWith(...phaseExtras: PhaseExtra[]): MealPlan {
  return {
    meals: [
      { id: "breakfast", name: "Breakfast", time: "08:00" },
      { id: "dinner", name: "Dinner", time: "19:30" },
    ],
    ...(phaseExtras.length > 0 && { phaseExtras }),
  };
}

function lutealAt(...times: string[]): PhaseExtra[] {
  return times.map((time) => ({ ...YOGURT, id: `luteal-${time}`, time }));
}

function adding(): PhaseExtras {
  let next = 0;

  return new PhaseExtras({ newId: () => `new-${(next += 1)}` });
}

describe("PhaseExtras", () => {
  it("adds a new extra 90 minutes after the latest meal, and the next one 90 minutes after that", () => {
    // arrange
    const extras = adding();

    // act
    const first = extras.withNew(planWith(), "luteal");
    const second = first && extras.withNew(first.plan, "luteal");

    // assert
    const snack = { phase: "luteal", name: "Extra snack", items: [] };

    expect(first?.added).toEqual({ ...snack, id: "new-1", time: "21:00" });
    expect(second?.added).toEqual({ ...snack, id: "new-2", time: "22:30" });
    expect(second?.plan).toEqual({
      ...planWith(),
      phaseExtras: [first?.added, second?.added],
    });
  });

  it("does not count another phase's extras as taken when it times a new one", () => {
    // act
    const grown = adding().withNew(planWith(YOGURT), "menstrual");

    // assert
    expect(grown?.added.time).toBe("21:00");
  });

  it.each<[string, MealPlan, string]>([
    [
      "the first free time after the latest entry when the day ends within 90 minutes",
      planWith(...lutealAt("23:00")),
      "23:15",
    ],
    [
      "the first free time of the day when nothing is free after the latest entry",
      {
        meals: [
          { id: "night", name: "Night", time: "00:00" },
          { id: "dinner", name: "Dinner", time: "19:30" },
        ],
        phaseExtras: lutealAt("00:15", "23:45"),
      },
      "00:30",
    ],
  ])("adds a new extra at %s", (_case, plan, expected) => {
    // act
    const grown = adding().withNew(plan, "luteal");

    // assert
    expect(grown?.added.time).toBe(expected);
  });

  it("adds none to a phase that holds the most, and still adds to another", () => {
    // arrange
    const full = planWith(
      ...lutealAt("20:00", "20:30", "21:00", "21:30", "22:00"),
    );

    // act
    const sixth = adding().withNew(full, "luteal");
    const other = adding().withNew(full, "menstrual");

    // assert
    expect(MOST_EXTRAS_IN_A_PHASE).toBe(5);
    expect(sixth).toBeUndefined();
    expect(other?.plan.phaseExtras).toHaveLength(6);
  });

  it("lists only the phase's extras, in time order", () => {
    // arrange
    const [late, early] = lutealAt("22:00", "10:00");
    const plan = planWith(late, { ...YOGURT, phase: "menstrual" }, early);

    // act
    const extras = PhaseExtras.of(plan, "luteal");

    // assert
    expect(extras).toEqual([early, late]);
  });

  it("lists the filled extras without the empty ones, in time order", () => {
    // arrange
    const [late, empty, early] = lutealAt("22:00", "21:00", "10:00");
    const filledLate = { ...late, items: [banana("a")] };
    const filledEarly = { ...early, items: [banana("b")] };

    // act
    const filled = PhaseExtras.filledOf(
      planWith(filledLate, empty, filledEarly),
      "luteal",
    );

    // assert
    expect(filled).toEqual([filledEarly, filledLate]);
  });

  it("keeps a new name without the spaces around it", () => {
    // act
    const renamed = PhaseExtras.renamed(
      planWith(YOGURT, { ...YOGURT, id: "other", time: "22:00" }),
      "yogurt",
      "  Late snack ",
    );

    // assert
    expect(renamed.phaseExtras?.map(({ name }) => name)).toEqual([
      "Late snack",
      "Cocoa yogurt",
    ]);
  });

  it("puts a retimed extra in its new place", () => {
    // arrange
    const plan = planWith(...lutealAt("10:00", "21:00"));

    // act
    const retimed = PhaseExtras.retimed(plan, "luteal-10:00", "22:00");

    // assert
    expect(
      PhaseExtras.of(retimed, "luteal").map(({ id, time }) => [id, time]),
    ).toEqual([
      ["luteal-21:00", "21:00"],
      ["luteal-10:00", "22:00"],
    ]);
  });

  it("removes an extra with its items and keeps the others", () => {
    // arrange
    const [kept] = lutealAt("10:00");
    const plan = planWith({ ...YOGURT, items: [banana("a")] }, kept);

    // act
    const without = PhaseExtras.without(plan, "yogurt");

    // assert
    expect(without).toStrictEqual(planWith(kept));
  });

  it("leaves no trace of extras when the last one is removed", () => {
    // act
    const without = PhaseExtras.without(planWith(YOGURT), "yogurt");

    // assert
    expect("phaseExtras" in without).toBe(false);
  });

  it("appends an item to only the extra it is given", () => {
    // arrange
    const [other] = lutealAt("10:00");
    const plan = planWith({ ...YOGURT, items: [banana("a")] }, other);

    // act
    const filled = PhaseExtras.withItem(plan, "yogurt", banana("b"));

    // assert
    expect(filled).toEqual(
      planWith({ ...YOGURT, items: [banana("a"), banana("b")] }, other),
    );
  });

  it("returns the same plan when the extra is full", () => {
    // arrange
    const plan = planWith({ ...YOGURT, items: bananas(MOST_ITEMS_IN_A_MEAL) });

    // act
    const filled = PhaseExtras.withItem(plan, "yogurt", banana("one-more"));

    // assert
    expect(filled).toBe(plan);
  });

  it("finds the other extra of the phase at a time", () => {
    // arrange
    const [early] = lutealAt("10:00");
    const plan = planWith(YOGURT, early, {
      ...YOGURT,
      id: "menstrual",
      phase: "menstrual",
      time: "11:00",
    });

    // act
    const takenAt = (time: string) => PhaseExtras.takenBy(plan, YOGURT, time);

    // assert
    expect(takenAt("10:00")).toEqual(early);
    expect(takenAt("21:00")).toBeUndefined();
    expect(takenAt("11:00")).toBeUndefined();
    expect(takenAt("19:30")).toBeUndefined();
  });

  it.each<[string, MealPlan]>([
    ["no extras", planWith()],
    [
      "the most extras a phase holds",
      planWith(...lutealAt("20:00", "20:30", "21:00", "21:30", "22:00")),
    ],
    [
      "extras of two phases at one time",
      planWith(YOGURT, { ...YOGURT, id: "other", phase: "menstrual" }),
    ],
    ["an extra at a base meal's time", planWith({ ...YOGURT, time: "19:30" })],
    ["a name of 40 characters", planWith({ ...YOGURT, name: "a".repeat(40) })],
    ["a full extra", planWith({ ...YOGURT, items: bananas(8) })],
  ])("is well formed with %s", (_case, plan) => {
    // act
    const wellFormed = PhaseExtras.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(true);
  });

  it.each<[string, MealPlan]>([
    [
      "more extras than a phase holds",
      planWith(
        ...lutealAt("20:00", "20:30", "21:00", "21:30", "22:00", "22:30"),
      ),
    ],
    ["an extra without a name", planWith({ ...YOGURT, name: "" })],
    ["a name with a space after it", planWith({ ...YOGURT, name: "Snack " })],
    ["a name of 41 characters", planWith({ ...YOGURT, name: "a".repeat(41) })],
    ["a time off the quarter hour", planWith({ ...YOGURT, time: "21:10" })],
    [
      "two extras of one phase at one time",
      planWith(YOGURT, { ...YOGURT, id: "other" }),
    ],
    ["more items than it holds", planWith({ ...YOGURT, items: bananas(9) })],
    ["an empty id", planWith({ ...YOGURT, id: "" })],
    [
      "a repeated id",
      planWith(YOGURT, { ...YOGURT, phase: "menstrual", time: "10:00" }),
    ],
    ["an empty list of extras", { ...planWith(), phaseExtras: [] }],
  ])("is not well formed with %s", (_case, plan) => {
    // act
    const wellFormed = PhaseExtras.isWellFormed(plan);

    // assert
    expect(wellFormed).toBe(false);
  });
});
