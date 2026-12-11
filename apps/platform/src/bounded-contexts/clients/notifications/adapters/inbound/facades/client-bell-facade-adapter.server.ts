import type { RecordClientNotificationUseCase } from "~/bounded-contexts/clients/notifications/domain/notification";
import type {
  ClientBellFacade,
  ClientBellItemDto,
} from "~/bounded-contexts/clients/public/client-bell-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type ClientBellFacadeOptions = {
  recordClientNotificationUseCase: Pick<
    RecordClientNotificationUseCase,
    "execute"
  >;
  unitOfWork: UnitOfWork;
};

export class ClientBellFacadeAdapter implements ClientBellFacade {
  constructor(private readonly options: ClientBellFacadeOptions) {}

  async record(dto: ClientBellItemDto): Promise<void> {
    await this.options.unitOfWork(() =>
      this.options.recordClientNotificationUseCase.execute({
        ...dto,
        arrivedAt: new Date(dto.arrivedAt),
      }),
    );
  }
}
