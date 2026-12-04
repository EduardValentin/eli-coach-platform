import type { ReadProgramWorkStartUseCase } from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type {
  ProgramWorkStartDto,
  ProgramWorkStartFacade,
} from "~/bounded-contexts/sales/public/program-work-start-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type ProgramWorkStartFacadeAdapterOptions = {
  readProgramWorkStartUseCase: ReadProgramWorkStartUseCase;
  unitOfWork: UnitOfWork;
};

export class ProgramWorkStartFacadeAdapter implements ProgramWorkStartFacade {
  constructor(private readonly options: ProgramWorkStartFacadeAdapterOptions) {}

  async programWorkStartOf(clientId: string): Promise<ProgramWorkStartDto> {
    const workStart = await this.options.unitOfWork(() =>
      this.options.readProgramWorkStartUseCase.execute(clientId),
    );

    return { clientId, workStartsAt: workStart?.toISOString() ?? null };
  }
}
