import type { ClientAllergensPort } from "./client-allergens-port";
import type { FoodAllergensPort } from "./food-allergens-port";
import type { LibraryExercisesPort } from "./library-exercises-port";
import { NutritionWarnings, type NutritionWarning } from "./nutrition-warnings";
import { PlacedNutritionIds } from "./placed-nutrition-ids";
import type { ProgramContent } from "./program-content";
import type { ProgramIncidentsPort } from "./program-incidents-port";
import { PublishWarnings, type PublishWarning } from "./publish-warnings";
import type { ClientLevel } from "./vocabulary";

type PublicationReport = {
  clientId: string;
  coachAccountId: string;
  versionNumber: number;
  level: ClientLevel;
  content: ProgramContent;
};

type DraftWarning = PublishWarning | NutritionWarning;

type ReportProgramPublicationUseCaseOptions = {
  clientAllergensPort: ClientAllergensPort;
  foodAllergensPort: Pick<FoodAllergensPort, "allergensOf">;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listFor">;
  programIncidentsPort: Pick<
    ProgramIncidentsPort,
    "programPublished" | "publicationWarningsNotCounted"
  >;
};

export class ReportProgramPublicationUseCase {
  constructor(
    private readonly options: ReportProgramPublicationUseCaseOptions,
  ) {}

  /** The publication stands whether or not its warnings could be read. */
  async execute(report: PublicationReport): Promise<void> {
    const { programIncidentsPort } = this.options;
    const { clientId, versionNumber } = report;

    try {
      const warnings = await this.warningsOf(report);

      programIncidentsPort.programPublished({
        clientId,
        versionNumber,
        warningCounts: this.countsByCode(warnings),
      });
    } catch (error) {
      programIncidentsPort.publicationWarningsNotCounted({
        clientId,
        versionNumber,
        error,
      });
    }
  }

  private async warningsOf({
    clientId,
    coachAccountId,
    level,
    content,
  }: PublicationReport): Promise<DraftWarning[]> {
    const { clientAllergensPort, foodAllergensPort, libraryExercisesPort } =
      this.options;
    const clientAllergens = await clientAllergensPort.allergensOf(clientId);
    const foodAllergens = await foodAllergensPort.allergensOf({
      coachAccountId,
      foodIds: PlacedNutritionIds.usedBy(content).foodIds,
    });
    const libraryExercises = await libraryExercisesPort.listFor(coachAccountId);

    return [
      ...PublishWarnings.of(content.plan.blocks, {
        level,
        exercisesById: new Map(
          libraryExercises.map((exercise) => [exercise.id, exercise]),
        ),
      }),
      ...NutritionWarnings.of({
        mealPlan: content.nutrition?.mealPlan,
        dailyCalories: content.nutrition?.dailyTargets?.dailyCalories ?? null,
        clientAllergens,
        foodAllergens,
      }),
    ];
  }

  private countsByCode(
    warnings: readonly DraftWarning[],
  ): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const { code } of warnings) {
      counts[code] = (counts[code] ?? 0) + 1;
    }

    return counts;
  }
}
