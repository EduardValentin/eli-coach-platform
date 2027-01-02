import { describe, expect, it } from "vitest";

import { withSwappableLunches } from "~test-support/placed-nutrition";
import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  snapshotOf,
} from "~test-support/version-documents";

import { AllergenFactsReading } from "./allergen-facts-reading";
import type { ClientAllergens } from "./client-allergens-port";
import type { FoodAllergens } from "./nutrition-warnings";
import { Program } from "./program";
import type { ProgramVersionSnapshot } from "./program-version";

const CLIENT_ID = "client-1";
const SWAPPABLE = withSwappableLunches(contentOf("", []));
const PLAIN = contentOf("", []);

function programWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: FIRST_PUBLISHED_AT,
    versions,
  });
}

function allergenFactsOf(
  program: Program,
  clientAllergens: ClientAllergens,
  foodAllergens: FoodAllergens = {},
) {
  const clientsAskedFor: string[] = [];
  const foodsAskedFor: (readonly string[])[] = [];
  const allergenFactsReading = new AllergenFactsReading({
    clientAllergensPort: {
      allergensOf: async (clientId) => {
        clientsAskedFor.push(clientId);

        return clientAllergens;
      },
    },
    foodAllergensPort: {
      allergensOfPlaced: async (foodIds) => {
        foodsAskedFor.push(foodIds);

        return foodAllergens;
      },
    },
  });

  return {
    clientsAskedFor,
    foodsAskedFor,
    reading: allergenFactsReading.of(program),
  };
}

describe("AllergenFactsReading", () => {
  it("reads her recorded allergens with what the foods of her versions' alternatives hold now", async () => {
    // arrange
    const program = programWith([snapshotOf(1, "published", SWAPPABLE)]);
    const recorded: ClientAllergens = {
      status: "recorded",
      known: ["fish"],
      inOwnWords: [],
    };
    const held: FoodAllergens = { tuna: ["fish"], rice: [] };
    const { reading, clientsAskedFor, foodsAskedFor } = allergenFactsOf(
      program,
      recorded,
      held,
    );

    // act
    const facts = await reading;

    // assert
    expect(facts).toEqual({ clientAllergens: recorded, foodAllergens: held });
    expect(clientsAskedFor).toEqual([CLIENT_ID]);
    expect(foodsAskedFor).toEqual([
      ["rice", "tuna", "wrap", "turkey", "stock"],
    ]);
  });

  it.each<ClientAllergens>([{ status: "not-asked" }, { status: "none" }])(
    "asks for no food when her allergens are $status",
    async (clientAllergens) => {
      // arrange
      const program = programWith([snapshotOf(1, "published", SWAPPABLE)]);
      const { reading, foodsAskedFor } = allergenFactsOf(
        program,
        clientAllergens,
      );

      // act
      const facts = await reading;

      // assert
      expect(facts).toEqual({ clientAllergens, foodAllergens: {} });
      expect(foodsAskedFor).toEqual([]);
    },
  );

  it("asks for no food when none of her versions holds an alternative", async () => {
    // arrange
    const program = programWith([
      snapshotOf(1, "published", PLAIN),
      snapshotOf(2, "draft", SWAPPABLE),
    ]);
    const recorded: ClientAllergens = {
      status: "recorded",
      known: ["fish"],
      inOwnWords: [],
    };
    const { reading, foodsAskedFor } = allergenFactsOf(program, recorded);

    // act
    const facts = await reading;

    // assert
    expect(facts).toEqual({ clientAllergens: recorded, foodAllergens: {} });
    expect(foodsAskedFor).toEqual([]);
  });
});
