import { describe, expect, it, vi } from "vitest";

import { Food, type FoodSnapshot } from "./food";
import type { FoodLibraryPort } from "./food-library-port";
import { ReadFoodAllergensByIdsUseCase } from "./read-food-allergens-by-ids-use-case";

const AT = new Date("2026-10-14T09:00:00.000Z");

function food(fields: Partial<FoodSnapshot> & { id: string }): Food {
  return Food.reconstitute({
    ownerAccountId: "coach-1",
    name: "Oats",
    category: "carb",
    icon: "grain",
    kcal: 389,
    protein: 16.9,
    carb: 66.3,
    fat: 6.9,
    defaultPortionGrams: 40,
    tagIds: [],
    allergens: null,
    archivedAt: null,
    createdAt: AT,
    updatedAt: AT,
    ...fields,
  });
}

describe("ReadFoodAllergensByIdsUseCase", () => {
  it("answers what each named food holds from one reading, whoever owns it, archived and unchecked foods included", async () => {
    // arrange
    const listByIds = vi.fn<FoodLibraryPort["listByIds"]>(async () => [
      food({ id: "oats", allergens: ["gluten"] }),
      food({ id: "milk", allergens: ["milk"], archivedAt: AT }),
      food({ id: "banana", allergens: null, ownerAccountId: "coach-2" }),
    ]);
    const readFoodAllergensByIdsUseCase = new ReadFoodAllergensByIdsUseCase({
      foodLibraryPort: { listByIds },
    });
    const foodIds = ["oats", "milk", "banana", "deleted"];

    // act
    const allergens = await readFoodAllergensByIdsUseCase.execute(foodIds);

    // assert
    expect(allergens).toEqual([
      { foodId: "oats", allergens: ["gluten"] },
      { foodId: "milk", allergens: ["milk"] },
      { foodId: "banana", allergens: null },
    ]);
    expect(listByIds).toHaveBeenCalledExactlyOnceWith(foodIds);
  });
});
