import type { ReadCheckInWeekdayUseCase } from "~/bounded-contexts/clients/client-profile/domain/client-settings";
import type {
  CheckInWeekdayDto,
  CheckInWeekdayFacade,
} from "~/bounded-contexts/clients/public/check-in-weekday-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type CheckInWeekdayFacadeAdapterOptions = {
  readCheckInWeekdayUseCase: ReadCheckInWeekdayUseCase;
  unitOfWork: UnitOfWork;
};

export class CheckInWeekdayFacadeAdapter implements CheckInWeekdayFacade {
  constructor(private readonly options: CheckInWeekdayFacadeAdapterOptions) {}

  async checkInWeekdayOf(clientId: string): Promise<CheckInWeekdayDto> {
    const preferredCheckInWeekday = await this.options.unitOfWork(() =>
      this.options.readCheckInWeekdayUseCase.execute(clientId),
    );

    return { clientId, preferredCheckInWeekday };
  }
}
