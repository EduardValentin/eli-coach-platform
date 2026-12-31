import type { DatabaseClient } from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import type {
  NutritionUsagePort,
  VersionNutritionUsage,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import { and, eq } from "drizzle-orm";

import {
  foodProgramUsagesTable,
  recipeProgramUsagesTable,
} from "~/bounded-contexts/programs/nutrition-library/adapters/outbound/persistence/schema.server";

type VersionReference = Pick<
  VersionNutritionUsage,
  "programId" | "versionNumber"
>;

export class PostgresNutritionUsageRepository implements NutritionUsagePort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async replaceVersionUsage({
    programId,
    versionNumber,
    foodIds,
    recipeIds,
  }: Omit<VersionNutritionUsage, "ownerAccountId">): Promise<void> {
    const version = { programId, versionNumber };

    await this.replaceFoods(version, foodIds);
    await this.replaceRecipes(version, recipeIds);
  }

  private async replaceFoods(
    version: VersionReference,
    foodIds: readonly string[],
  ): Promise<void> {
    await this.executor
      .delete(foodProgramUsagesTable)
      .where(
        and(
          eq(foodProgramUsagesTable.programId, version.programId),
          eq(foodProgramUsagesTable.versionNumber, version.versionNumber),
        ),
      );

    if (foodIds.length === 0) return;

    await this.executor
      .insert(foodProgramUsagesTable)
      .values(foodIds.map((foodId) => ({ ...version, foodId })));
  }

  private async replaceRecipes(
    version: VersionReference,
    recipeIds: readonly string[],
  ): Promise<void> {
    await this.executor
      .delete(recipeProgramUsagesTable)
      .where(
        and(
          eq(recipeProgramUsagesTable.programId, version.programId),
          eq(recipeProgramUsagesTable.versionNumber, version.versionNumber),
        ),
      );

    if (recipeIds.length === 0) return;

    await this.executor
      .insert(recipeProgramUsagesTable)
      .values(recipeIds.map((recipeId) => ({ ...version, recipeId })));
  }
}
