import { describe, expect, it } from "vitest";

import { withSwappableLunches } from "~test-support/placed-nutrition";
import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  snapshotOf,
} from "~test-support/version-documents";
import { zonedDaysPort } from "~test-support/zoned-days";

import { AllergenFactsReading } from "./allergen-facts-reading";
import type { ClientAllergens } from "./client-allergens-port";
import type { FoodAllergens } from "./nutrition-warnings";
import { Program } from "./program";
import type { ProgramVersionSnapshot } from "./program-version";
import type { StoredRecipeSwap } from "./recipe-swaps-port";
import { SwapDayReading } from "./swap-day";
import { SwapRecipeUseCase } from "./swap-recipe-use-case";

const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";
const MONDAY_MORNING = new Date("2026-12-14T08:00:00.000Z");
const MONDAY_NOON = new Date("2026-12-14T12:00:00.000Z");
const TODAY = "2026-12-14";
const NEXT_MONDAY = "2026-12-21";
const SWAPPABLE = withSwappableLunches(contentOf("", []));

const NO_ALLERGENS: ClientAllergens = { status: "none" };
const FISH_ALLERGY: ClientAllergens = {
  status: "recorded",
  known: ["fish"],
  inOwnWords: [],
};
const CHECKED_FOODS: FoodAllergens = {
  rice: [],
  tuna: ["fish"],
  wrap: ["gluten"],
  turkey: [],
  stock: [],
};

/** Day 1 is Friday 2026-12-04 and the one block lasts four weeks, so the plan ends on Thursday 2026-12-31. */
function programWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some(({ status }) => status !== "draft")
      ? FIRST_PUBLISHED_AT
      : null,
    versions,
  });
}

const PUBLISHED = programWith([snapshotOf(1, "published", SWAPPABLE)]);

type Arrangement = {
  clientId?: string | null;
  program?: Program | null;
  timeZone?: string | null;
  now?: Date;
  clientAllergens?: ClientAllergens;
  foodAllergens?: FoodAllergens;
};

type Swap = {
  versionNumber?: number;
  day?: string;
  placedRecipeId?: string;
  alternativeId?: string;
};

function swapRecipe({
  clientId = CLIENT_ID,
  program = PUBLISHED,
  timeZone = "UTC",
  now = MONDAY_MORNING,
  clientAllergens = NO_ALLERGENS,
  foodAllergens = CHECKED_FOODS,
}: Arrangement = {}) {
  const recorded: StoredRecipeSwap[] = [];
  const incidents: unknown[] = [];
  const clockPort = { now: () => now };
  const swapRecipeUseCase = new SwapRecipeUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    programStorePort: { findByClientId: async () => program },
    swapDayReading: new SwapDayReading({
      clientTimeZonePort: { timeZoneOf: async () => timeZone },
      zonedDaysPort,
      clockPort,
    }),
    allergenFactsReading: new AllergenFactsReading({
      clientAllergensPort: { allergensOf: async () => clientAllergens },
      foodAllergensPort: { allergensOfPlaced: async () => foodAllergens },
    }),
    zonedDaysPort,
    recipeSwapsPort: {
      record: async (swap) => {
        recorded.push(swap);
      },
    },
    programIncidentsPort: {
      recipeSwapped: (incident) => {
        incidents.push(incident);
      },
    },
    clockPort,
  });

  return {
    recorded,
    incidents,
    swap: ({
      versionNumber = 1,
      day = TODAY,
      placedRecipeId = "pilaf",
      alternativeId = "tuna-bowl",
    }: Swap = {}) =>
      swapRecipeUseCase.execute({
        authSubjectId: AUTH_SUBJECT_ID,
        versionNumber,
        day,
        placedRecipeId,
        alternativeId,
      }),
  };
}

describe("SwapRecipeUseCase", () => {
  it.each([TODAY, NEXT_MONDAY, "2026-12-28"])(
    "records her swap for %s on her published version at the clock's moment",
    async (day) => {
      // arrange
      const { swap, recorded } = swapRecipe();

      // act
      const answer = await swap({ day });

      // assert
      expect(answer).toBe("swapped");
      expect(recorded).toEqual([
        {
          programId: "program-1",
          versionNumber: 1,
          day,
          placedRecipeId: "pilaf",
          alternativeId: "tuna-bowl",
          swappedAt: MONDAY_MORNING,
        },
      ]);
    },
  );

  it("reports the swap by its ids only", async () => {
    // arrange
    const { swap, incidents } = swapRecipe();

    // act
    await swap();

    // assert
    expect(incidents).toEqual([
      {
        clientId: CLIENT_ID,
        versionNumber: 1,
        day: TODAY,
        placedRecipeId: "pilaf",
        alternativeId: "tuna-bowl",
      },
    ]);
  });

  it("records each of two swaps of the same recipe on the same day, leaving the store to keep the last", async () => {
    // arrange
    const { swap, recorded } = swapRecipe();

    // act
    const first = await swap({ alternativeId: "tuna-bowl" });
    const second = await swap({ alternativeId: "turkey-wrap" });

    // assert
    expect([first, second]).toEqual(["swapped", "swapped"]);
    expect(recorded.map(({ alternativeId }) => alternativeId)).toEqual([
      "tuna-bowl",
      "turkey-wrap",
    ]);
  });

  it.each<[string, Arrangement]>([
    ["no client", { clientId: null }],
    ["no program", { program: null }],
    [
      "only a draft",
      { program: programWith([snapshotOf(1, "draft", SWAPPABLE)]) },
    ],
  ])(
    "answers that the plan changed for an account with %s and records nothing",
    async (_case, arrangement) => {
      // arrange
      const { swap, recorded, incidents } = swapRecipe(arrangement);

      // act
      const answer = await swap();

      // assert
      expect(answer).toBe("plan-changed");
      expect(recorded).toEqual([]);
      expect(incidents).toEqual([]);
    },
  );

  it.each(["2026-12-07", "2026-12-13", "2026-02-30", "next monday"])(
    "answers that the day has passed for %j and records nothing",
    async (day) => {
      // arrange
      const { swap, recorded, incidents } = swapRecipe();

      // act
      const answer = await swap({ day });

      // assert
      expect(answer).toBe("day-passed");
      expect(recorded).toEqual([]);
      expect(incidents).toEqual([]);
    },
  );

  it("answers that the day has passed once it has in her time zone, though not yet in UTC", async () => {
    // arrange
    const { swap, recorded } = swapRecipe({
      timeZone: "Pacific/Auckland",
      now: MONDAY_NOON,
    });

    // act
    const answer = await swap({ day: TODAY });

    // assert
    expect(answer).toBe("day-passed");
    expect(recorded).toEqual([]);
  });

  describe("a version that is not the one shown for the day", () => {
    const VERSION_TWO_PUBLISHED = programWith([
      snapshotOf(1, "superseded", SWAPPABLE),
      snapshotOf(2, "published", SWAPPABLE),
      { ...snapshotOf(3, "draft", SWAPPABLE), number: 3 },
    ]);

    it.each([
      ["the version a newer one replaced", 1],
      ["a draft's number", 3],
      ["a number her program does not have", 9],
    ])(
      "answers that the plan changed for %s and records nothing",
      async (_case, versionNumber) => {
        // arrange
        const { swap, recorded, incidents } = swapRecipe({
          program: VERSION_TWO_PUBLISHED,
        });

        // act
        const answer = await swap({ versionNumber });

        // assert
        expect(answer).toBe("plan-changed");
        expect(recorded).toEqual([]);
        expect(incidents).toEqual([]);
      },
    );

    it("records a swap on the version that replaced it", async () => {
      // arrange
      const { swap, recorded } = swapRecipe({
        program: VERSION_TWO_PUBLISHED,
      });

      // act
      const answer = await swap({ versionNumber: 2 });

      // assert
      expect(answer).toBe("swapped");
      expect(recorded).toMatchObject([{ versionNumber: 2, day: TODAY }]);
    });
  });

  it("answers that the plan changed for a day after her plan's last day and records nothing", async () => {
    // arrange
    const { swap, recorded } = swapRecipe();

    // act
    const answer = await swap({ day: "2027-01-04" });

    // assert
    expect(answer).toBe("plan-changed");
    expect(recorded).toEqual([]);
  });

  it("stores a swap for her today in UTC when her time zone is one the calendar cannot read", async () => {
    // arrange
    const { swap, recorded } = swapRecipe({ timeZone: "Nowhere/Zone" });

    // act
    const answer = await swap();

    // assert
    expect(answer).toBe("swapped");
    expect(recorded).toHaveLength(1);
  });

  it("counts her plan's days in her time zone", async () => {
    // arrange
    const { swap, recorded } = swapRecipe({ timeZone: "Pacific/Auckland" });

    // act
    const lastDay = await swap({ day: "2027-01-01" });
    const dayAfter = await swap({ day: "2027-01-02" });

    // assert
    expect([lastDay, dayAfter]).toEqual(["not-offered", "plan-changed"]);
    expect(recorded).toEqual([]);
  });

  it.each<[string, Swap]>([
    ["a recipe placed on another weekday", { day: "2026-12-15" }],
    ["an alternative of another recipe", { alternativeId: "broth" }],
    ["the placed recipe itself", { alternativeId: "pilaf" }],
    ["an alternative in place of itself", { placedRecipeId: "tuna-bowl" }],
    ["a recipe the version does not place", { placedRecipeId: "stew" }],
    ["an alternative the version does not hold", { alternativeId: "stew" }],
  ])(
    "answers that the alternative is not offered for %s and records nothing",
    async (_case, asked) => {
      // arrange
      const { swap, recorded, incidents } = swapRecipe();

      // act
      const answer = await swap(asked);

      // assert
      expect(answer).toBe("not-offered");
      expect(recorded).toEqual([]);
      expect(incidents).toEqual([]);
    },
  );

  it("answers that an alternative holding one of her allergens is not offered, and records the safe one", async () => {
    // arrange
    const { swap, recorded } = swapRecipe({ clientAllergens: FISH_ALLERGY });

    // act
    const unsafe = await swap({ alternativeId: "tuna-bowl" });
    const safe = await swap({ alternativeId: "turkey-wrap" });

    // assert
    expect([unsafe, safe]).toEqual(["not-offered", "swapped"]);
    expect(recorded.map(({ alternativeId }) => alternativeId)).toEqual([
      "turkey-wrap",
    ]);
  });

  it("answers that an alternative with a food nobody checked is not offered to a client with recorded allergens", async () => {
    // arrange
    const { swap, recorded } = swapRecipe({
      clientAllergens: FISH_ALLERGY,
      foodAllergens: { ...CHECKED_FOODS, turkey: null },
    });

    // act
    const answer = await swap({ alternativeId: "turkey-wrap" });

    // assert
    expect(answer).toBe("not-offered");
    expect(recorded).toEqual([]);
  });
});
