import {
  isCausedByDatabaseError,
  type DatabaseClient,
  type DatabaseExecutor,
} from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import {
  SwapGroup,
  type SwapGroupAddition,
  type SwapGroupLibraryPort,
  type SwapGroupReference,
  type SwapGroupRemoval,
  type SwapGroupReplacement,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNull,
  notInArray,
  sql,
  type SQL,
} from "drizzle-orm";

import {
  foodsTable,
  foodSwapGroupMembersTable,
  foodSwapGroupsConstraints,
  foodSwapGroupsTable,
} from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/schema.server";

const UNIQUE_VIOLATION_CODE = "23505";

type Membership = { swapGroupId: string; foodIds: readonly string[] };

export class PostgresSwapGroupLibraryRepository implements SwapGroupLibraryPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async list(ownerAccountId: string): Promise<SwapGroup[]> {
    const rows = await this.executor
      .select({
        ...getTableColumns(foodSwapGroupsTable),
        foodIds: this.activeFoodIdsOfSwapGroup(),
      })
      .from(foodSwapGroupsTable)
      .where(eq(foodSwapGroupsTable.ownerAccountId, ownerAccountId))
      .orderBy(
        asc(sql`lower(${foodSwapGroupsTable.name})`),
        asc(foodSwapGroupsTable.id),
      );

    return rows.map((row) => SwapGroup.reconstitute(row));
  }

  async add(swapGroup: SwapGroup): Promise<SwapGroupAddition> {
    const { foodIds, ...row } = swapGroup.toSnapshot();

    try {
      await this.executor.transaction(async (transaction) => {
        await transaction.insert(foodSwapGroupsTable).values(row);
        await this.claimFoods(transaction, { swapGroupId: row.id, foodIds });
      });

      return "added";
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async replace(swapGroup: SwapGroup): Promise<SwapGroupReplacement> {
    const { id, ownerAccountId, name, foodIds, updatedAt } =
      swapGroup.toSnapshot();

    try {
      return await this.executor.transaction(async (transaction) => {
        const updated = await transaction
          .update(foodSwapGroupsTable)
          .set({ name, updatedAt })
          .where(this.isOwned({ ownerAccountId, swapGroupId: id }))
          .returning({ id: foodSwapGroupsTable.id });

        if (updated.length === 0) return "missing";

        const membership = { swapGroupId: id, foodIds };
        await this.releaseActiveFoodsOutside(transaction, membership);
        await this.claimFoods(transaction, membership);

        return "replaced";
      });
    } catch (error) {
      return this.nameTakenOrRethrow(error);
    }
  }

  async remove(reference: SwapGroupReference): Promise<SwapGroupRemoval> {
    const removed = await this.executor
      .delete(foodSwapGroupsTable)
      .where(this.isOwned(reference))
      .returning({ id: foodSwapGroupsTable.id });

    return removed.length === 0 ? "missing" : "removed";
  }

  private isOwned({ ownerAccountId, swapGroupId }: SwapGroupReference) {
    return and(
      eq(foodSwapGroupsTable.id, swapGroupId),
      eq(foodSwapGroupsTable.ownerAccountId, ownerAccountId),
    );
  }

  private activeFoodIdsOfSwapGroup(): SQL<string[]> {
    const foodIds = this.executor
      .select({ foodId: foodSwapGroupMembersTable.foodId })
      .from(foodSwapGroupMembersTable)
      .innerJoin(
        foodsTable,
        eq(foodsTable.id, foodSwapGroupMembersTable.foodId),
      )
      .where(
        and(
          eq(foodSwapGroupMembersTable.swapGroupId, foodSwapGroupsTable.id),
          isNull(foodsTable.archivedAt),
        ),
      )
      .orderBy(asc(sql`lower(${foodsTable.name})`), asc(foodsTable.id));

    return sql<string[]>`array(${foodIds})`;
  }

  private async releaseActiveFoodsOutside(
    transaction: DatabaseExecutor,
    { swapGroupId, foodIds }: Membership,
  ): Promise<void> {
    const activeFoodIds = transaction
      .select({ id: foodsTable.id })
      .from(foodsTable)
      .where(isNull(foodsTable.archivedAt));

    await transaction
      .delete(foodSwapGroupMembersTable)
      .where(
        and(
          eq(foodSwapGroupMembersTable.swapGroupId, swapGroupId),
          notInArray(foodSwapGroupMembersTable.foodId, [...foodIds]),
          inArray(foodSwapGroupMembersTable.foodId, activeFoodIds),
        ),
      );
  }

  private async claimFoods(
    transaction: DatabaseExecutor,
    { swapGroupId, foodIds }: Membership,
  ): Promise<void> {
    if (foodIds.length === 0) return;

    // Sorted so that two saves claiming the same foods lock them in one order
    // and cannot deadlock.
    const memberships = [...foodIds]
      .sort()
      .map((foodId) => ({ foodId, swapGroupId }));

    await transaction
      .insert(foodSwapGroupMembersTable)
      .values(memberships)
      .onConflictDoUpdate({
        target: foodSwapGroupMembersTable.foodId,
        set: { swapGroupId },
      });
  }

  private nameTakenOrRethrow(error: unknown): "name-taken" {
    const nameTaken = isCausedByDatabaseError(
      error,
      ({ code, constraint }) =>
        code === UNIQUE_VIOLATION_CODE &&
        constraint === foodSwapGroupsConstraints.nameUnique,
    );

    if (!nameTaken) {
      throw error;
    }

    return "name-taken";
  }
}
