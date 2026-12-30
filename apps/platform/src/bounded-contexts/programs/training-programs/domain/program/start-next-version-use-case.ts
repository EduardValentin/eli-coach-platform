import type { ClockPort } from "../clock-port";
import type { ClientIdentityPort } from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { ExerciseUsagePort } from "./exercise-usage-port";
import type { NutritionUsagePort } from "./nutrition-usage-port";
import type { ProgramStorePort } from "./program-store-port";

type StartNextVersionCommand = { clientId: string; coachAccountId: string };

export type StartNextVersionResult = {
  status:
    | "started"
    | "continued"
    | "unknown-client"
    | "no-program"
    | "nothing-published"
    | "coaching-ended";
};

type StartNextVersionUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId" | "addDraft">;
  exerciseUsagePort: ExerciseUsagePort;
  nutritionUsagePort: NutritionUsagePort;
  clockPort: ClockPort;
};

export class StartNextVersionUseCase {
  constructor(private readonly options: StartNextVersionUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
  }: StartNextVersionCommand): Promise<StartNextVersionResult> {
    const {
      clientIdentityPort,
      coachingEndedPort,
      programStorePort,
      exerciseUsagePort,
      nutritionUsagePort,
      clockPort,
    } = this.options;

    if (!(await clientIdentityPort.find(clientId))) {
      return { status: "unknown-client" };
    }

    const program = await programStorePort.findByClientId(clientId);

    if (!program) {
      return { status: "no-program" };
    }

    const start = program.startNextVersion(clockPort.now());

    if (start.status !== "started") {
      return {
        status: start.status === "draft-exists" ? "continued" : start.status,
      };
    }
    if (await coachingEndedPort.hasEnded(clientId)) {
      return { status: "coaching-ended" };
    }
    if ((await programStorePort.addDraft(start.program)) === "draft-exists") {
      return { status: "continued" };
    }

    const usage = start.program.draftUsage(coachAccountId);

    if (usage) {
      await exerciseUsagePort.recordVersionUsage(usage);
    }

    const nutritionUsage = start.program.draftNutritionUsage(coachAccountId);

    if (nutritionUsage) {
      await nutritionUsagePort.recordVersionUsage(nutritionUsage);
    }

    return { status: "started" };
  }
}
