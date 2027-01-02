import { describe, expect, it, vi } from "vitest";

import { Food, type FoodSnapshot } from "./food";
import type { FoodLibraryPort } from "./food-library-port";
import { ReadFoodAllergensUseCase } from "./read-food-allergens-use-case";

const AT = new Date("2026-10-14T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-1";

function food(fields: Partial<FoodSnapshot> & { id: string }): Food {
  return Food.reconstitute({
    ownerAccountId: COACH_ACCOUNT_ID,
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

describe("ReadFoodAllergensUseCase", () => {
  it("answers what each of the coach's foods holds from one reading, archived and unchecked foods included", async () => {
    // arrange
    const referenced = vi.fn<FoodLibraryPort["referenced"]>(async () => [
      food({ id: "oats", allergens: ["gluten"] }),
      food({ id: "milk", allergens: ["milk"], archivedAt: AT }),
      food({ id: "banana", allergens: null }),
    ]);
    const readFoodAllergensUseCase = new ReadFoodAllergensUseCase({
      foodLibraryPort: { referenced },
    });
    const reference = {
      ownerAccountId: COACH_ACCOUNT_ID,
      foodIds: ["oats", "milk", "banana", "someone-elses"],
    };

    // act
    const allergens = await readFoodAllergensUseCase.execute(reference);

    // assert
    expect(allergens).toEqual([
      { foodId: "oats", allergens: ["gluten"] },
      { foodId: "milk", allergens: ["milk"] },
      { foodId: "banana", allergens: null },
    ]);
    expect(referenced).toHaveBeenCalledExactlyOnceWith(reference);
  });
});
