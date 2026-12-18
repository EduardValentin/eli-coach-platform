import type { FindNextWeeklyCheckInUseCase } from "~/bounded-contexts/clients/check-ins/domain/check-in";
import type {
  WeeklyCheckInCallDto,
  WeeklyCheckInCallsFacade,
} from "~/bounded-contexts/clients/public/weekly-check-in-calls-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type WeeklyCheckInCallsFacadeOptions = {
  findNextWeeklyCheckInUseCase: FindNextWeeklyCheckInUseCase;
  unitOfWork: UnitOfWork;
};

export class WeeklyCheckInCallsFacadeAdapter implements WeeklyCheckInCallsFacade {
  constructor(private readonly options: WeeklyCheckInCallsFacadeOptions) {}

  async nextWeeklyCallOf({
    clientId,
    after,
  }: {
    clientId: string;
    after: string;
  }): Promise<WeeklyCheckInCallDto | null> {
    const next = await this.options.unitOfWork(() =>
      this.options.findNextWeeklyCheckInUseCase.execute({
        clientId,
        after: new Date(after),
      }),
    );

    return next
      ? { checkInId: next.id, startsAt: next.startsAt.toISOString() }
      : null;
  }
}
