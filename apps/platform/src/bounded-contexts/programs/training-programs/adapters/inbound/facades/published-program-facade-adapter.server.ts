import type { FindPublishedProgramUseCase } from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  PublishedProgramDto,
  PublishedProgramFacade,
} from "~/bounded-contexts/programs/training-programs/public/published-program-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type PublishedProgramFacadeAdapterOptions = {
  findPublishedProgramUseCase: FindPublishedProgramUseCase;
  unitOfWork: UnitOfWork;
};

export class PublishedProgramFacadeAdapter implements PublishedProgramFacade {
  constructor(private readonly options: PublishedProgramFacadeAdapterOptions) {}

  async publishedProgramOf(
    clientId: string,
  ): Promise<PublishedProgramDto | null> {
    const published = await this.options.unitOfWork(() =>
      this.options.findPublishedProgramUseCase.execute({ clientId }),
    );

    return published
      ? {
          programId: published.programId,
          dayOne: published.dayOne.toISOString(),
        }
      : null;
  }
}
