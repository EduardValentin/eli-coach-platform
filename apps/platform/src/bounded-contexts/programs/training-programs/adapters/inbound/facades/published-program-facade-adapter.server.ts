import type {
  FindPublishedProgramUseCase,
  ListPublishedProgramsUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  ClientPublishedProgramDto,
  PublishedProgramDto,
  PublishedProgramFacade,
} from "~/bounded-contexts/programs/training-programs/public/published-program-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type PublishedProgramFacadeAdapterOptions = {
  findPublishedProgramUseCase: FindPublishedProgramUseCase;
  listPublishedProgramsUseCase: ListPublishedProgramsUseCase;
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

  async publishedPrograms(): Promise<ClientPublishedProgramDto[]> {
    const published = await this.options.unitOfWork(() =>
      this.options.listPublishedProgramsUseCase.execute(),
    );

    return published.map(({ clientId, programId, dayOne }) => ({
      clientId,
      programId,
      dayOne: dayOne.toISOString(),
    }));
  }
}
