import {
  isCausedByDatabaseError,
  type DatabaseClient,
  type DatabaseExecutor,
} from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import {
  Food,
  type FoodAddition,
  type FoodLibraryPort,
  type FoodReference,
  type FoodReplacement,
  type FoodsReference,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm";

import {
  foodsConstraints,
  foodsTable,
  foodTagsTable,
  nutritionTagsTable,
} from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/schema.server";

const UNIQUE_VIOLATION_CODE = "23505";

export class PostgresFoodLibraryRepository implements FoodLibraryPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async list(ownerAccountId: string): Promise<Food[]> {
    const rows = await this.selectFoods()
      .where(
        and(
          eq(foodsTable.ownerAccountId, ownerAccountId),
          isNull(foodsTable.archivedAt),
        ),
      )
      .orderBy(asc(sql`lower(${foodsTable.name})`), asc(foodsTable.id));

    return rows.map((row) => Food.reconstitute(row));
  }

  async find({ ownerAccountId, foodId }: FoodReference): Promise<Food | null> {
    const [row] = await this.selectFoods()
      .where(
        and(
          eq(foodsTable.id, foodId),
          eq(foodsTable.ownerAccountId, ownerAccountId),
        ),
      )
      .limit(1);

    return row ? Food.reconstitute(row) : null;
  }

  async referenced({
    ownerAccountId,
    foodIds,
  }: FoodsReference): Promise<Food[]> {
    if (foodIds.length === 0) return [];

    const rows = await this.selectFoods()
      .where(
        and(
          inArray(foodsTable.id, [...foodIds]),
          eq(foodsTable.ownerAccountId, ownerAccountId),
        ),
      )
      .orderBy(asc(sql`lower(${foodsTable.name})`), asc(foodsTable.id));

    return rows.map((row) => Food.reconstitute(row));
  }

  async listByIds(foodIds: readonly string[]): Promise<Food[]> {
    if (foodIds.length === 0) return [];

    const rows = await this.selectFoods()
      .where(inArray(foodsTable.id, [...foodIds]))
      .orderBy(asc(sql`lower(${foodsTable.name})`), asc(foodsTable.id));

    return rows.map((row) => Food.reconstitute(row));
  }

  async ownedIdsAmong(
    ownerAccountId: string,
    foodIds: readonly string[],
  ): Promise<string[]> {
    if (foodIds.length === 0) return [];

    const rows = await this.executor
      .select({ id: foodsTable.id })
      .from(foodsTable)
      .where(
        and(
          inArray(foodsTable.id, [...foodIds]),
          eq(foodsTable.ownerAccountId, ownerAccountId),
        ),
      );

    return rows.map(({ id }) => id);
  }

  async add(food: Food): Promise<FoodAddition> {
    const { tagIds, ...row } = food.toSnapshot();

    try {
      await this.executor.transaction(async (transaction) => {
        await transaction.insert(foodsTable).values(row);
        await this.tag(transaction, row.id, tagIds);
      });

      return "added";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async replace(food: Food): Promise<FoodReplacement> {
    const {
      id,
      ownerAccountId,
      createdAt: _createdAt,
      tagIds,
      ...columns
    } = food.toSnapshot();

    try {
      await this.executor.transaction(async (transaction) => {
        await transaction
          .update(foodsTable)
          .set(columns)
          .where(
            and(
              eq(foodsTable.id, id),
              eq(foodsTable.ownerAccountId, ownerAccountId),
            ),
          );
        await transaction
          .delete(foodTagsTable)
          .where(eq(foodTagsTable.foodId, id));
        await this.tag(transaction, id, tagIds);
      });

      return "replaced";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  private selectFoods() {
    return this.executor
      .select({ ...getTableColumns(foodsTable), tagIds: this.tagIdsOfFood() })
      .from(foodsTable)
      .$dynamic();
  }

  private tagIdsOfFood(): SQL<string[]> {
    const tagIds = this.executor
      .select({ tagId: foodTagsTable.tagId })
      .from(foodTagsTable)
      .innerJoin(
        nutritionTagsTable,
        eq(nutritionTagsTable.id, foodTagsTable.tagId),
      )
      .where(eq(foodTagsTable.foodId, foodsTable.id))
      .orderBy(asc(nutritionTagsTable.displayOrder));

    return sql<string[]>`array(${tagIds})`;
  }

  private async tag(
    transaction: DatabaseExecutor,
    foodId: string,
    tagIds: readonly string[],
  ): Promise<void> {
    if (tagIds.length === 0) return;

    await transaction
      .insert(foodTagsTable)
      .values(tagIds.map((tagId) => ({ foodId, tagId })));
  }

  private nameTakenOrRethrow(error: unknown): "name-taken" {
    const nameTaken = isCausedByDatabaseError(
      error,
      ({ code, constraint }) =>
        code === UNIQUE_VIOLATION_CODE &&
        constraint === foodsConstraints.nameUnique,
    );

    if (!nameTaken) {
      throw error;
    }

    return "name-taken";
  }
}
