import { type DatabaseClient } from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import type {
  RecipeSwapKey,
  RecipeSwapsPort,
  StoredRecipeSwap,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { and, eq } from "drizzle-orm";

import { recipeSwapsTable } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/schema.server";

export class PostgresRecipeSwapsRepository implements RecipeSwapsPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async listOf(programId: string): Promise<StoredRecipeSwap[]> {
    return this.executor
      .select()
      .from(recipeSwapsTable)
      .where(eq(recipeSwapsTable.programId, programId));
  }

  async record(swap: StoredRecipeSwap): Promise<void> {
    await this.executor
      .insert(recipeSwapsTable)
      .values(swap)
      .onConflictDoUpdate({
        target: [
          recipeSwapsTable.programId,
          recipeSwapsTable.versionNumber,
          recipeSwapsTable.day,
          recipeSwapsTable.placedRecipeId,
        ],
        set: {
          alternativeId: swap.alternativeId,
          swappedAt: swap.swappedAt,
        },
      });
  }

  async remove({
    programId,
    versionNumber,
    day,
    placedRecipeId,
  }: RecipeSwapKey): Promise<boolean> {
    const removed = await this.executor
      .delete(recipeSwapsTable)
      .where(
        and(
          eq(recipeSwapsTable.programId, programId),
          eq(recipeSwapsTable.versionNumber, versionNumber),
          eq(recipeSwapsTable.day, day),
          eq(recipeSwapsTable.placedRecipeId, placedRecipeId),
        ),
      )
      .returning({ placedRecipeId: recipeSwapsTable.placedRecipeId });

    return removed.length > 0;
  }
}
