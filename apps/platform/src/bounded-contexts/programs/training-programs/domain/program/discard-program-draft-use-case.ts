import type { ClientIdentityPort } from "./client-identity-port";
import type { ExerciseUsagePort } from "./exercise-usage-port";
import type { NutritionUsagePort } from "./nutrition-usage-port";
import type { ProgramStorePort } from "./program-store-port";

type DiscardProgramDraftCommand = { clientId: string; coachAccountId: string };

export type DiscardProgramDraftResult =
  | { status: "discarded"; left: "nothing" | "published-program" }
  | { status: "unknown-client" | "no-program" | "not-a-draft" };

type DiscardProgramDraftUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId" | "removeDraft">;
  exerciseUsagePort: ExerciseUsagePort;
  nutritionUsagePort: NutritionUsagePort;
};

export class DiscardProgramDraftUseCase {
  constructor(private readonly options: DiscardProgramDraftUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
  }: DiscardProgramDraftCommand): Promise<DiscardProgramDraftResult> {
    const {
      clientIdentityPort,
      programStorePort,
      exerciseUsagePort,
      nutritionUsagePort,
    } = this.options;

    if (!(await clientIdentityPort.find(clientId))) {
      return { status: "unknown-client" };
    }

    const program = await programStorePort.findByClientId(clientId);

    if (!program) {
      return { status: "no-program" };
    }

    const usage = program.draftUsage(coachAccountId);
    const nutritionUsage = program.draftNutritionUsage(coachAccountId);

    if (!usage || !nutritionUsage) {
      return { status: "not-a-draft" };
    }
    if ((await programStorePort.removeDraft(program)) !== "removed") {
      return { status: "not-a-draft" };
    }

    await exerciseUsagePort.recordVersionUsage({ ...usage, exerciseIds: [] });
    await nutritionUsagePort.recordVersionUsage({
      ...nutritionUsage,
      foodIds: [],
      recipeIds: [],
    });

    return {
      status: "discarded",
      left:
        program.draftDiscard() === "whole-program"
          ? "nothing"
          : "published-program",
    };
  }
}
