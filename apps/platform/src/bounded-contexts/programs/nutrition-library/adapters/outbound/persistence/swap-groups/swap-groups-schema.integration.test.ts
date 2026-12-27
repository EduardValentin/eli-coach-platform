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

const FRUIT_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const SNACKS_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const APPLE_ID = "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";
const BANANA_ID = "4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a";
const COACH_ACCOUNT_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";
const OTHER_COACH_ACCOUNT_ID = "6e5d4c3b-2a1f-4e0d-9c8b-7a6f5e4d3c2b";

const insertCoachSql = `
  insert into app.accounts (id, auth_subject_id, role) values ($1, $2, 'COACH')
`;

const insertFoodSql = `
  insert into app.foods
    (id, owner_account_id, name, category, icon, kcal, protein, carb, fat, default_portion_grams, created_at, updated_at)
  values
    ($1, $2, $3, 'carb', 'apple', 52, 0.3, 14, 0.2, 100, '2026-12-27T09:00:00Z', '2026-12-27T09:00:00Z')
`;

const insertSwapGroupSql = `
  insert into app.food_swap_groups (id, owner_account_id, name, created_at, updated_at)
  values ($1, $2, $3, '2026-12-27T09:00:00Z', '2026-12-27T09:00:00Z')
`;

type SwapGroupRow = { id?: string; ownerAccountId?: string; name?: string };

type MembershipRow = { foodId: string; swapGroupId: string };

describe("swap groups schema", () => {
  beforeAll(async () => {
    await suite.start();
  });

  beforeEach(async () => {
    await insertCoach(COACH_ACCOUNT_ID);
    await insertCoach(OTHER_COACH_ACCOUNT_ID);
    await insertFood(APPLE_ID, "Apple");
    await insertFood(BANANA_ID, "Banana");
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it("refuses a second group of the same coach whose name differs only in case and spaces", async () => {
    // arrange
    await insertSwapGroup({ name: "Fruit" });

    // act
    const duplicate = insertSwapGroup({ id: SNACKS_ID, name: " fruit " });

    // assert
    await expect(duplicate).rejects.toThrow(
      /food_swap_groups_owner_name_unique/,
    );
    expect(await countRows("app.food_swap_groups")).toBe(1);
  });

  it("keeps the same name for groups of two coaches", async () => {
    // arrange
    await insertSwapGroup({ name: "Fruit" });

    // act
    await insertSwapGroup({
      id: SNACKS_ID,
      ownerAccountId: OTHER_COACH_ACCOUNT_ID,
      name: "Fruit",
    });

    // assert
    expect(await countRows("app.food_swap_groups")).toBe(2);
  });

  it("refuses a second group for one food", async () => {
    // arrange
    await insertSwapGroup({});
    await insertSwapGroup({ id: SNACKS_ID, name: "Snacks" });
    await insertMembership({ foodId: APPLE_ID, swapGroupId: FRUIT_ID });

    // act
    const second = insertMembership({
      foodId: APPLE_ID,
      swapGroupId: SNACKS_ID,
    });

    // assert
    await expect(second).rejects.toThrow(/food_swap_group_members_pkey/);
    expect(await memberships()).toEqual([
      { foodId: APPLE_ID, swapGroupId: FRUIT_ID },
    ]);
  });

  it("removes a group's memberships with the group and leaves its foods", async () => {
    // arrange
    await insertSwapGroup({});
    await insertMembership({ foodId: APPLE_ID, swapGroupId: FRUIT_ID });
    await insertMembership({ foodId: BANANA_ID, swapGroupId: FRUIT_ID });

    // act
    await suite.postgres.executeSql({
      sql: "delete from app.food_swap_groups where id = $1",
      values: [FRUIT_ID],
    });

    // assert
    expect(await memberships()).toEqual([]);
    expect(await countRows("app.foods")).toBe(2);
  });

  it("removes a food's membership with the food and leaves its group", async () => {
    // arrange
    await insertSwapGroup({});
    await insertMembership({ foodId: APPLE_ID, swapGroupId: FRUIT_ID });
    await insertMembership({ foodId: BANANA_ID, swapGroupId: FRUIT_ID });

    // act
    await suite.postgres.executeSql({
      sql: "delete from app.foods where id = $1",
      values: [APPLE_ID],
    });

    // assert
    expect(await memberships()).toEqual([
      { foodId: BANANA_ID, swapGroupId: FRUIT_ID },
    ]);
    expect(await countRows("app.food_swap_groups")).toBe(1);
  });
});

function insertCoach(accountId: string): Promise<unknown> {
  return suite.postgres.executeSql({
    sql: insertCoachSql,
    values: [accountId, `user_${accountId}`],
  });
}

function insertFood(foodId: string, name: string): Promise<unknown> {
  return suite.postgres.executeSql({
    sql: insertFoodSql,
    values: [foodId, COACH_ACCOUNT_ID, name],
  });
}

function insertSwapGroup(row: SwapGroupRow): Promise<unknown> {
  return suite.postgres.executeSql({
    sql: insertSwapGroupSql,
    values: [
      row.id ?? FRUIT_ID,
      row.ownerAccountId ?? COACH_ACCOUNT_ID,
      row.name ?? "Fruit",
    ],
  });
}

function insertMembership(row: MembershipRow): Promise<unknown> {
  return suite.postgres.executeSql({
    sql: "insert into app.food_swap_group_members (food_id, swap_group_id) values ($1, $2)",
    values: [row.foodId, row.swapGroupId],
  });
}

function memberships(): Promise<MembershipRow[]> {
  return suite.postgres.queryRows<MembershipRow>({
    sql: `select food_id as "foodId", swap_group_id as "swapGroupId"
      from app.food_swap_group_members order by food_id`,
    values: [],
  });
}

function countRows(tableName: string): Promise<number> {
  return suite.postgres.countRows({
    tableName,
    values: [],
    whereClause: "true",
  });
}
