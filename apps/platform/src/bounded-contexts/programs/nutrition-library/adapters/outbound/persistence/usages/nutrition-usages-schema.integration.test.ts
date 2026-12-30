import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { PostgresFoodLibraryRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/foods/postgres-food-library-repository.server";
import { PostgresRecipeLibraryRepository } from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/recipes/postgres-recipe-library-repository.server";
import {
  NutritionOwnership,
  RecordNutritionUsageUseCase,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";

import { PostgresNutritionUsageRepository } from "./postgres-nutrition-usage-repository.server";

const suite = new ApiIntegrationTestSuite();

const COACH_ACCOUNT_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";
const OTHER_COACH_ACCOUNT_ID = "6e5d4c3b-2a1f-4e0d-9c8b-7a6f5e4d3c2b";
const PROGRAM_ID = "8a7f6e5d-4c3b-4a2f-9e1d-0c9b8a7f6e5d";
const OATS_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const ARCHIVED_MILK_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const OTHER_COACHS_RICE_ID = "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";
const PORRIDGE_ID = "4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a";
const ARCHIVED_SHAKE_ID = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const OTHER_COACHS_CURRY_ID = "6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c";
const ARCHIVED_AT = "2026-10-15T09:00:00Z";

const insertCoachSql = `
  insert into app.accounts (id, auth_subject_id, role) values ($1, $2, 'COACH')
`;

const insertFoodSql = `
  insert into app.foods
    (id, owner_account_id, name, category, icon, kcal, protein, carb, fat, default_portion_grams, archived_at, created_at, updated_at)
  values
    ($1, $2, $3, 'carb', 'grain', 389, 16.9, 66.3, 6.9, 40, $4, '2026-10-14T09:00:00Z', '2026-10-14T09:00:00Z')
`;

const insertRecipeSql = `
  insert into app.recipes
    (id, owner_account_id, name, prep_minutes, cook_minutes, instructions, archived_at, created_at, updated_at)
  values
    ($1, $2, $3, 5, 10, '', $4, '2026-10-14T09:00:00Z', '2026-10-14T09:00:00Z')
`;

type UsageRow = { versionNumber: number; itemId: string };

type LibraryRow = {
  id: string;
  ownerAccountId?: string;
  name: string;
  archivedAt?: string;
};

describe("nutrition usages schema", () => {
  beforeAll(async () => {
    await suite.start();
  });

  beforeEach(async () => {
    await insertCoach(COACH_ACCOUNT_ID);
    await insertCoach(OTHER_COACH_ACCOUNT_ID);
    await insertLibraryRow(insertFoodSql, { id: OATS_ID, name: "Oats" });
    await insertLibraryRow(insertFoodSql, {
      id: ARCHIVED_MILK_ID,
      name: "Milk",
      archivedAt: ARCHIVED_AT,
    });
    await insertLibraryRow(insertFoodSql, {
      id: OTHER_COACHS_RICE_ID,
      ownerAccountId: OTHER_COACH_ACCOUNT_ID,
      name: "Rice",
    });
    await insertLibraryRow(insertRecipeSql, {
      id: PORRIDGE_ID,
      name: "Porridge",
    });
    await insertLibraryRow(insertRecipeSql, {
      id: ARCHIVED_SHAKE_ID,
      name: "Shake",
      archivedAt: ARCHIVED_AT,
    });
    await insertLibraryRow(insertRecipeSql, {
      id: OTHER_COACHS_CURRY_ID,
      ownerAccountId: OTHER_COACH_ACCOUNT_ID,
      name: "Curry",
    });
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it("refuses to delete a food a program version places", async () => {
    // arrange
    await usages().replaceVersionUsage({
      programId: PROGRAM_ID,
      versionNumber: 1,
      foodIds: [OATS_ID],
      recipeIds: [],
    });

    // act
    const deleting = suite.postgres.executeSql({
      sql: "delete from app.foods where id = $1",
      values: [OATS_ID],
    });

    // assert
    await expect(deleting).rejects.toThrow(
      /food_program_usages_food_id_foods_id_fk/,
    );
    expect(await foodUsages()).toEqual([{ versionNumber: 1, itemId: OATS_ID }]);
  });

  it("refuses to delete a recipe a program version places", async () => {
    // arrange
    await usages().replaceVersionUsage({
      programId: PROGRAM_ID,
      versionNumber: 1,
      foodIds: [],
      recipeIds: [PORRIDGE_ID],
    });

    // act
    const deleting = suite.postgres.executeSql({
      sql: "delete from app.recipes where id = $1",
      values: [PORRIDGE_ID],
    });

    // assert
    await expect(deleting).rejects.toThrow(
      /recipe_program_usages_recipe_id_recipes_id_fk/,
    );
    expect(await recipeUsages()).toEqual([
      { versionNumber: 1, itemId: PORRIDGE_ID },
    ]);
  });

  it("replaces what one version places and leaves another version's rows", async () => {
    // arrange
    const both = {
      programId: PROGRAM_ID,
      foodIds: [OATS_ID, ARCHIVED_MILK_ID],
      recipeIds: [PORRIDGE_ID, ARCHIVED_SHAKE_ID],
    };
    await usages().replaceVersionUsage({ ...both, versionNumber: 1 });
    await usages().replaceVersionUsage({ ...both, versionNumber: 2 });

    // act
    await usages().replaceVersionUsage({
      programId: PROGRAM_ID,
      versionNumber: 2,
      foodIds: [OATS_ID],
      recipeIds: [],
    });

    // assert
    expect(await foodUsages()).toEqual([
      { versionNumber: 1, itemId: OATS_ID },
      { versionNumber: 1, itemId: ARCHIVED_MILK_ID },
      { versionNumber: 2, itemId: OATS_ID },
    ]);
    expect(await recipeUsages()).toEqual([
      { versionNumber: 1, itemId: PORRIDGE_ID },
      { versionNumber: 1, itemId: ARCHIVED_SHAKE_ID },
    ]);
  });

  it("records an archived food and recipe of the coach", async () => {
    // act
    const result = await recordUsage({
      foodIds: [OATS_ID, ARCHIVED_MILK_ID],
      recipeIds: [PORRIDGE_ID, ARCHIVED_SHAKE_ID],
    });

    // assert
    expect(result).toEqual({ status: "recorded" });
    expect(await foodUsages()).toEqual([
      { versionNumber: 1, itemId: OATS_ID },
      { versionNumber: 1, itemId: ARCHIVED_MILK_ID },
    ]);
    expect(await recipeUsages()).toEqual([
      { versionNumber: 1, itemId: PORRIDGE_ID },
      { versionNumber: 1, itemId: ARCHIVED_SHAKE_ID },
    ]);
  });

  it.each([
    ["food", { foodIds: [OATS_ID, OTHER_COACHS_RICE_ID], recipeIds: [] }],
    [
      "recipe",
      { foodIds: [], recipeIds: [PORRIDGE_ID, OTHER_COACHS_CURRY_ID] },
    ],
  ])("records nothing when a %s is another coach's", async (_case, placed) => {
    // act
    const result = await recordUsage(placed);

    // assert
    expect(result).toEqual({ status: "unknown-item" });
    expect(await foodUsages()).toEqual([]);
    expect(await recipeUsages()).toEqual([]);
  });
});

function usages(): PostgresNutritionUsageRepository {
  return new PostgresNutritionUsageRepository(
    suite.postgres.applicationDatabase(),
  );
}

function recordUsage(placed: { foodIds: string[]; recipeIds: string[] }) {
  const database = suite.postgres.applicationDatabase();

  return new RecordNutritionUsageUseCase({
    nutritionOwnership: new NutritionOwnership({
      foodLibraryPort: new PostgresFoodLibraryRepository(database),
      recipeLibraryPort: new PostgresRecipeLibraryRepository(database),
    }),
    nutritionUsagePort: usages(),
  }).execute({
    ownerAccountId: COACH_ACCOUNT_ID,
    programId: PROGRAM_ID,
    versionNumber: 1,
    ...placed,
  });
}

function foodUsages(): Promise<UsageRow[]> {
  return suite.postgres.queryRows<UsageRow>({
    sql: `select version_number as "versionNumber", food_id as "itemId"
      from app.food_program_usages order by version_number, food_id`,
    values: [],
  });
}

function recipeUsages(): Promise<UsageRow[]> {
  return suite.postgres.queryRows<UsageRow>({
    sql: `select version_number as "versionNumber", recipe_id as "itemId"
      from app.recipe_program_usages order by version_number, recipe_id`,
    values: [],
  });
}

function insertLibraryRow(sql: string, row: LibraryRow): Promise<unknown> {
  return suite.postgres.executeSql({
    sql,
    values: [
      row.id,
      row.ownerAccountId ?? COACH_ACCOUNT_ID,
      row.name,
      row.archivedAt ?? null,
    ],
  });
}

function insertCoach(accountId: string): Promise<unknown> {
  return suite.postgres.executeSql({
    sql: insertCoachSql,
    values: [accountId, `user_${accountId}`],
  });
}
