import { describe, expect, it } from "vitest";

import { NutritionOwnership } from "./nutrition-ownership";

const COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000001";
const OTHER_COACH_ACCOUNT_ID = "c0000000-0000-4000-8000-000000000002";
const OATS_ID = "f0000000-0000-4000-8000-000000000001";
const ARCHIVED_MILK_ID = "f0000000-0000-4000-8000-000000000002";
const OTHER_COACHS_RICE_ID = "f0000000-0000-4000-8000-000000000003";
const PORRIDGE_ID = "e0000000-0000-4000-8000-000000000001";
const ARCHIVED_CURRY_ID = "e0000000-0000-4000-8000-000000000002";
const OTHER_COACHS_STEW_ID = "e0000000-0000-4000-8000-000000000003";
const UNKNOWN_ID = "d0000000-0000-4000-8000-000000000404";

const FOOD_OWNERS = new Map([
  [OATS_ID, COACH_ACCOUNT_ID],
  [ARCHIVED_MILK_ID, COACH_ACCOUNT_ID],
  [OTHER_COACHS_RICE_ID, OTHER_COACH_ACCOUNT_ID],
]);

const RECIPE_OWNERS = new Map([
  [PORRIDGE_ID, COACH_ACCOUNT_ID],
  [ARCHIVED_CURRY_ID, COACH_ACCOUNT_ID],
  [OTHER_COACHS_STEW_ID, OTHER_COACH_ACCOUNT_ID],
]);

const STORED_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function ownedAmong(ownerOf: ReadonlyMap<string, string>) {
  return async (ownerAccountId: string, ids: readonly string[]) => {
    if (!ids.every((id) => STORED_ID.test(id))) {
      throw new Error("invalid input syntax for type uuid");
    }

    return [...new Set(ids)].filter((id) => ownerOf.get(id) === ownerAccountId);
  };
}

function createNutritionOwnership() {
  return new NutritionOwnership({
    foodLibraryPort: { ownedIdsAmong: ownedAmong(FOOD_OWNERS) },
    recipeLibraryPort: { ownedIdsAmong: ownedAmong(RECIPE_OWNERS) },
  });
}

describe("NutritionOwnership", () => {
  it("answers yes when every food and recipe is the coach's, archived ones included", async () => {
    // arrange
    const nutritionOwnership = createNutritionOwnership();

    // act
    const hers = await nutritionOwnership.ownsAll({
      ownerAccountId: COACH_ACCOUNT_ID,
      foodIds: [OATS_ID, ARCHIVED_MILK_ID],
      recipeIds: [PORRIDGE_ID, ARCHIVED_CURRY_ID],
    });

    // assert
    expect(hers).toBe(true);
  });

  it("answers yes for a food and a recipe named more than once", async () => {
    // arrange
    const nutritionOwnership = createNutritionOwnership();

    // act
    const hers = await nutritionOwnership.ownsAll({
      ownerAccountId: COACH_ACCOUNT_ID,
      foodIds: [OATS_ID, OATS_ID],
      recipeIds: [PORRIDGE_ID, PORRIDGE_ID],
    });

    // assert
    expect(hers).toBe(true);
  });

  it("answers yes when nothing is named", async () => {
    // arrange
    const nutritionOwnership = createNutritionOwnership();

    // act
    const hers = await nutritionOwnership.ownsAll({
      ownerAccountId: COACH_ACCOUNT_ID,
      foodIds: [],
      recipeIds: [],
    });

    // assert
    expect(hers).toBe(true);
  });

  it.each([
    {
      named: "one food is another coach's",
      foodIds: [OATS_ID, OTHER_COACHS_RICE_ID],
      recipeIds: [PORRIDGE_ID],
    },
    {
      named: "one recipe is another coach's",
      foodIds: [OATS_ID],
      recipeIds: [PORRIDGE_ID, OTHER_COACHS_STEW_ID],
    },
    {
      named: "one food is in no library",
      foodIds: [UNKNOWN_ID],
      recipeIds: [],
    },
    {
      named: "one recipe is in no library",
      foodIds: [],
      recipeIds: [UNKNOWN_ID],
    },
    {
      named: "a food id is not an id a library could hold",
      foodIds: [OATS_ID, "oats"],
      recipeIds: [],
    },
    {
      named: "a recipe id is not an id a library could hold",
      foodIds: [],
      recipeIds: [PORRIDGE_ID, ""],
    },
  ])("answers no when $named", async ({ foodIds, recipeIds }) => {
    // arrange
    const nutritionOwnership = createNutritionOwnership();

    // act
    const hers = await nutritionOwnership.ownsAll({
      ownerAccountId: COACH_ACCOUNT_ID,
      foodIds,
      recipeIds,
    });

    // assert
    expect(hers).toBe(false);
  });
});
