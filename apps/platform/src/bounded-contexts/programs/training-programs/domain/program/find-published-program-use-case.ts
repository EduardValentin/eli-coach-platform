import type { ProgramStorePort } from "./program-store-port";

type FindPublishedProgramUseCaseOptions = {
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
};

export class FindPublishedProgramUseCase {
  constructor(private readonly options: FindPublishedProgramUseCaseOptions) {}

  async execute({
    clientId,
  }: {
    clientId: string;
  }): Promise<{ programId: string; dayOne: Date } | null> {
    const program =
      await this.options.programStorePort.findByClientId(clientId);
    const plan = program?.publishedPlan();

    return program && plan
      ? { programId: program.id, dayOne: plan.dayOne }
      : null;
  }
}
