import type { RecordNutritionUsageUseCase } from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import type {
  NutritionUsageFacade,
  VersionNutritionUsage,
  VersionNutritionUsageRecording,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-usage-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type NutritionUsageFacadeAdapterOptions = {
  recordNutritionUsageUseCase: RecordNutritionUsageUseCase;
  unitOfWork: UnitOfWork;
};

export class NutritionUsageFacadeAdapter implements NutritionUsageFacade {
  constructor(private readonly options: NutritionUsageFacadeAdapterOptions) {}

  async recordVersionUsage({
    coachAccountId,
    ...usage
  }: VersionNutritionUsage): Promise<VersionNutritionUsageRecording> {
    const result = await this.options.unitOfWork(() =>
      this.options.recordNutritionUsageUseCase.execute({
        ownerAccountId: coachAccountId,
        ...usage,
      }),
    );

    return { status: result.status };
  }
}
