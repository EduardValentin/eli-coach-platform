import type {
  ProgramStorePort,
  PublishedProgramOfClient,
} from "./program-store-port";

type ListPublishedProgramsUseCaseOptions = {
  programStorePort: Pick<ProgramStorePort, "listPublished">;
};

export class ListPublishedProgramsUseCase {
  constructor(private readonly options: ListPublishedProgramsUseCaseOptions) {}

  execute(): Promise<PublishedProgramOfClient[]> {
    return this.options.programStorePort.listPublished();
  }
}
