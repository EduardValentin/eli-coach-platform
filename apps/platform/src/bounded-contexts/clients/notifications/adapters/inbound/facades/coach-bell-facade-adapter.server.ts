import type { RecordCoachNotificationUseCase } from "~/bounded-contexts/clients/notifications/domain/notification";
import type {
  CoachBellFacade,
  CoachBellItemDto,
} from "~/bounded-contexts/clients/public/coach-bell-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type CoachBellFacadeOptions = {
  recordCoachNotificationUseCase: Pick<
    RecordCoachNotificationUseCase,
    "execute"
  >;
  unitOfWork: UnitOfWork;
};

export class CoachBellFacadeAdapter implements CoachBellFacade {
  constructor(private readonly options: CoachBellFacadeOptions) {}

  async record(dto: CoachBellItemDto): Promise<void> {
    await this.options.unitOfWork(() =>
      this.options.recordCoachNotificationUseCase.execute({
        ...dto,
        arrivedAt: new Date(dto.arrivedAt),
      }),
    );
  }
}
