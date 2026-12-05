import type { ProgramWorkStartPort } from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ProgramWorkStartFacade } from "~/bounded-contexts/sales/public/program-work-start-facade";

export class SalesProgramWorkStartAdapter implements ProgramWorkStartPort {
  constructor(
    private readonly programWorkStartFacade: ProgramWorkStartFacade,
  ) {}

  async workStartOf(clientId: string): Promise<Date | null> {
    const { workStartsAt } =
      await this.programWorkStartFacade.programWorkStartOf(clientId);

    return workStartsAt === null ? null : new Date(workStartsAt);
  }
}
