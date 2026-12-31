import type { NutritionOwnership } from "./nutrition-ownership";
import type {
  NutritionUsagePort,
  VersionNutritionUsage,
} from "./nutrition-usage-port";

export type RecordNutritionUsageResult = {
  status: "recorded" | "unknown-item";
};

type RecordNutritionUsageUseCaseOptions = {
  nutritionOwnership: NutritionOwnership;
  nutritionUsagePort: NutritionUsagePort;
};

export class RecordNutritionUsageUseCase {
  constructor(private readonly options: RecordNutritionUsageUseCaseOptions) {}

  async execute({
    ownerAccountId,
    ...usage
  }: VersionNutritionUsage): Promise<RecordNutritionUsageResult> {
    const { nutritionOwnership, nutritionUsagePort } = this.options;
    const foodIds = [...new Set(usage.foodIds)];
    const recipeIds = [...new Set(usage.recipeIds)];
    const hers = await nutritionOwnership.ownsAll({
      ownerAccountId,
      foodIds,
      recipeIds,
    });

    if (!hers) {
      return { status: "unknown-item" };
    }

    await nutritionUsagePort.replaceVersionUsage({
      ...usage,
      foodIds,
      recipeIds,
    });

    return { status: "recorded" };
  }
}
