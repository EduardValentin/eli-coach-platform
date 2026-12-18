import type {
  PublishedProgram,
  PublishedProgramPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { PublishedProgramFacade } from "~/bounded-contexts/programs/training-programs/public/published-program-facade";

export class TrainingProgramsPublishedProgramAdapter implements PublishedProgramPort {
  constructor(
    private readonly publishedProgramFacade: PublishedProgramFacade,
  ) {}

  async findFor(clientId: string): Promise<PublishedProgram | null> {
    const published =
      await this.publishedProgramFacade.publishedProgramOf(clientId);

    return published
      ? { programId: published.programId, dayOne: new Date(published.dayOne) }
      : null;
  }
}
