import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";

const suite = new ApiIntegrationTestSuite();

const COACH_ACCOUNT_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";
const PROGRAM_ID = "8a7f6e5d-4c3b-4a2f-9e1d-0c9b8a7f6e5d";
const OATS_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const PORRIDGE_ID = "4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a";

const insertCoachSql = `
  insert into app.accounts (id, auth_subject_id, role) values ($1, $2, 'COACH')
`;

const insertFoodSql = `
  insert into app.foods
    (id, owner_account_id, name, category, icon, kcal, protein, carb, fat, default_portion_grams, created_at, updated_at)
  values
    ($1, $2, $3, 'carb', 'grain', 389, 16.9, 66.3, 6.9, 40, '2026-10-14T09:00:00Z', '2026-10-14T09:00:00Z')
`;

const insertRecipeSql = `
  insert into app.recipes
    (id, owner_account_id, name, prep_minutes, cook_minutes, instructions, created_at, updated_at)
  values
    ($1, $2, $3, 5, 10, '', '2026-10-14T09:00:00Z', '2026-10-14T09:00:00Z')
`;

const insertFoodUsageSql = `
  insert into app.food_program_usages (food_id, program_id, version_number) values ($1, $2, 1)
`;

const insertRecipeUsageSql = `
  insert into app.recipe_program_usages (recipe_id, program_id, version_number) values ($1, $2, 1)
`;

type UsageRow = { versionNumber: number; itemId: string };

describe("nutrition usages schema", () => {
  beforeAll(async () => {
    await suite.start();
  });

  beforeEach(async () => {
    await suite.postgres.executeSql({
      sql: insertCoachSql,
      values: [COACH_ACCOUNT_ID, `user_${COACH_ACCOUNT_ID}`],
    });
    await suite.postgres.executeSql({
      sql: insertFoodSql,
      values: [OATS_ID, COACH_ACCOUNT_ID, "Oats"],
    });
    await suite.postgres.executeSql({
      sql: insertRecipeSql,
      values: [PORRIDGE_ID, COACH_ACCOUNT_ID, "Porridge"],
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
    await suite.postgres.executeSql({
      sql: insertFoodUsageSql,
      values: [OATS_ID, PROGRAM_ID],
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
    await suite.postgres.executeSql({
      sql: insertRecipeUsageSql,
      values: [PORRIDGE_ID, PROGRAM_ID],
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
});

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
