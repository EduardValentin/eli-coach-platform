import type {
  SettleRenewalUseCase,
  StartPaidPeriodUseCase,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type PaidPeriodFacadeAdapterOptions = {
  settleRenewalUseCase: SettleRenewalUseCase;
  startPaidPeriodUseCase: StartPaidPeriodUseCase;
  unitOfWork: UnitOfWork;
};

export class PaidPeriodFacadeAdapter implements PaidPeriodFacade {
  constructor(private readonly options: PaidPeriodFacadeAdapterOptions) {}

  async startPaidPeriod(delivery: {
    clientId: string;
    dayOne: string;
  }): Promise<void> {
    await this.options.unitOfWork(() =>
      this.options.startPaidPeriodUseCase.execute({
        clientId: delivery.clientId,
        dayOne: new Date(delivery.dayOne),
      }),
    );
  }

  async settleRenewal(clientId: string): Promise<void> {
    await this.options.unitOfWork(() =>
      this.options.settleRenewalUseCase.execute(clientId),
    );
  }
}
